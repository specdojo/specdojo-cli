---
name: specdojo-commit-message
description: commit メッセージ（題名と本文）を書く・直すときの決まり。自分で commit するとき、commit の文案を利用者に示すとき、executor の報告に題名と本文の案を書くときに使う。題名、本文、流し直しの書き分け、リポジトリごとの違い、Refs の扱い、例を扱う。 Use when writing or revising a commit message, proposing one for approval, or reporting commit subjects and bodies as an executor. Covers subjects, bodies, reruns, differences between product and project repositories, the Refs trailer, and examples.
---

# commit メッセージを書く

runner が自動で作る記帳と統合の commit には使わない。

## 先に確かめる

1. そのリポジトリに独自の決まり（`commit_body_instructions`、commitlint の設定、`CONTRIBUTING.md`）があれば、この skill より優先する。executor は plan の指示を優先する。
2. commit に入る差分を全部読む。題名と本文は、依頼や項目の題名からでなく、差分から書く。
3. 言語は、プロダクトリポジトリでは直近の commit に、プロジェクトリポジトリでは `output_locale` に合わせる。

## 題名

- 形は `<type>(<scope>): <要約>`。scope は、そのリポジトリで使っているときだけ書く。
- type は変更の中身で選ぶ。利用者から見た動きを足すなら `feat`、誤りを直すなら `fix`、文書だけなら `docs`、動きを変えない整理なら `refactor`、当てはまるものがなければ `chore`。
- 要約には、この commit で変えたことを書く。目的や作業の名前、「指摘を直す」「対応する」だけの文にしない。
- 要約は 70 文字以内を目安にし、1 行目の全体で 100 文字を超えない。文末に句点を付けない。
- 1 文に収まらないときは、commit を分けられないかを先に考える。分けられなければ中心の変更を題名に、残りを本文に書く。

## 本文

- なぜ変えたかを先に書き、変えたことの要点を続ける。差分を読めば分かる一覧は書かない。
- 読み手が疑問に思う別の案を採らなかったときは、その理由を書く。
- 確かめていないことを、確かめたように書かない。
- 題名を繰り返さない。1 行は 100 文字以内にし、段落の間を 1 行空ける。

## 流し直し・手直し

- 前の commit との違いを書き、前と同じ題名を使わない。`(run 2)` や「再修正」で区別しない。
- 前の commit へ畳むときは `fixup! <前の題名>` とする。畳むと本文は消えるため、残したい理由は畳む先に書く。

## リポジトリごとの違い

| 置き場       | 読み手                 | 書き方                                                                                           |
| ------------ | ---------------------- | ------------------------------------------------------------------------------------------------ |
| プロダクト   | 上流の開発者と利用者   | 製品の言葉で書く。題名と本文に、登録簿の ID、個票・plan・result などの作業の管理の用語を書かない |
| プロジェクト | 作業の経緯を追う参加者 | 登録簿の ID と管理の用語を使ってよい。ID だけで済ませず、何を変えたかを書く                      |

## Refs の行

関連する登録簿の項目があれば、どちらのリポジトリでも、本文の後に 1 行空けて `Refs: <project-id>:<PJR-XXXX>` を項目ごとに 1 行書く。executor は書かない（runner が足す）。

## executor が報告するとき

`commit_subjects` には要約だけを書く（type と scope は runner が足す）。`commit_bodies` には本文だけを書く。

## 例

悪い例（何を変えたかが分からず、上流の読み手に通じない）:

```text
fix: PJR-AB12 の 2 回目の指摘を直す
```

良い例:

```text
fix: 月末をまたぐ集計で翌月の初日が抜けないようにする

終端の日を含めずに比べていたため、初日の売上が合計に入らなかった。
終端に 1 日を足す案は、時刻付きの記録を余分に数えるため採らなかった。

Refs: prj-0001:PJR-AB12
```
