---
name: specdojo-criteria-writing
description: SpecDojo の登録簿の個票の完了条件を書く・直す手順。起票の後に完了条件を埋めるとき、exec run に流す前に完了条件を見直すとき、確かめた結果の直す点を完了条件に足すときに使う。検証できる形、検査と親の検証、CHANGELOG、保護された設定、未決の点、書式の注意を扱う。 Use when writing or correcting the done criteria of a SpecDojo register ticket, after filing it, before exec run, or when adding corrections. Covers verifiable wording, checks and parent validations, CHANGELOG, protected settings, and undecided points.
---

# SpecDojo の個票の完了条件を書く

この skill は、登録簿の個票（`pjr-<id>-<topic>.md`）の `完了条件` を書く・直すときの手順である。完了条件は `exec plan` の入力になり、executor はこれを作業の基準にする。曖昧なまま実行へ流すと、agent が意図と違う範囲を実装する。

会話と記録の言語は、オーケストレーター本文の「言語の決め方」（設定の `output_locale`、無ければ `ja`。利用者が別の言語で話しかけたら会話だけ合わせる）に従う。

## 手順

1. 個票の `概要` と `入力` を読む。会話で確かめた事実と委任の範囲だけを材料にし、足りない事実は推測で埋めない。利用者に聞くか、`_TODO_` のまま残して何が足りないかを伝える。
2. 下の「書くこと」と「書き方の注意」に沿って案を作り、利用者に示して承認を得る。
3. 承認を得てから、案を `tmp/` などのファイルに書き、`npx specdojo register update --project <project-id> --id <PJR-XXXX> --section 完了条件 --section-file <path> --commit` で記帳する。
   作業内容の表に行を足すときは `register update --work-add` を使う。完了条件の差し替えは今までどおり `--section 完了条件 --section-file <path>` で行う。
4. 実行の前に確かめたいときは、`npx specdojo exec plan --project <project-id> --register <PJR-XXXX>` で plan を作り、完了条件が意図どおりに入るかを見る。

## 書くこと

- 検証できる形で書く。何を変えれば終わりか、どう確かめるかが、文から読み取れるようにする。
- 作業を終える前に流す検査（型検査・lint・単体テストなど）と、通すべき親の検証を書く。
- CHANGELOG の書き方は、プロジェクトの運用メモ（`npx specdojo where playbook --project <project-id>` で引く）の決まりに従うと書く。決まりがなければ、各項目が CHANGELOG の同じ節へ直接書くと並べて流したときに統合で衝突しやすいことを踏まえ、書き方を利用者と決める。公開済みの版の節は変えないと書く。
- 決まりがないときの推奨は、項目では `CHANGELOG.md` を変えず、個票の対応結果に「CHANGELOG に書く事項」の小節を作って区分（追加・変更・不具合修正など）と行の文案を書かせ、リリースでその小節を集める方式である。
- 保護された設定に触れる場合は、案を個票の対応結果に書き、pipeline では報告の `handoff` にも書くと指示する。反映は利用者の承認のもとで行うと書く。
- 未決の点は `_UNDECIDED_` で残すか、executor に決めさせて理由を記録させるかを明記する。記録の先は個票の対応結果とし、pipeline では報告の `handoff` にも書かせる。
- 動きを変える条件では、変えない場合（例外）も書く。例外を書かないと、executor が直すべきでない場合まで変える。
- 章を外す・移す条件では、その章を参照するテストやリンクの直しも書く。書かないと、親の検証で古いテストが落ちて止まる。
- 図（mermaid など）を変える条件では、描いて確かめることを書く。文字の上で正しくても、描くと意図どおりに並ばないことがある。
- 「result に書く」と指示するのは、executor が result を直接書ける実行形式に限る。pipeline では executor は result を編集しない。

## 書き方の注意

- 完了条件の中に、見出しの形の文字列（連番付きの小節の見出しなど）をそのまま書かない。executor が見出しと取り違え、完了条件の文の途中に記録を差し込む。
- 読むだけの文書はパスで書かず、名前で書く。runner は完了条件に書かれたパスを変更の範囲と推定し、同じパスを書いた項目どうしを順番待ちにする。
- Markdown では、`*` や `_` を含む語（glob など）をコードの書式にする。コードの書式の中を空白で始めたり終えたりしない。
- 素の URL は markdownlint の MD034 で commit が止まるため、`<https://...>` と書く。
