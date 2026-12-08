---
name: specdojo-onboarding
description: SpecDojo を導入した直後や、登録簿の起票の内容に設定が足りないと分かったときに、登録簿と設定の状況を読み、プロダクトのリポジトリとそのブランチの流れなどを利用者に 1 問ずつ聞いて `.specdojo/specdojo.config.json` を整える手順。`config init` の直後、「何から始めればよいか」と聞かれたとき、コードの変更を含む todo があるのに `repos` が無いときに使う。
---

# SpecDojo の導入と設定を整える

この skill は、導入の直後や設定の不足に気づいたときに、オーケストレーターが利用者に順に聞いて `.specdojo/specdojo.config.json` を整える手順である。設定キーの意味は `docs/ja/specdojo/references/specdojo-config-reference.md` を正とし、ここに再掲しない。

## 最初の起票へ進める

`config init` の直後に使えるのは register である。catalog や schedule は設定キーの追加が要るため、いきなり案内しない。登録簿がまだ無ければ、次の順で進める。

```bash
npx specdojo register scaffold --project <project-id>
npx specdojo register add --project <project-id> --type todo --title "<title>"
npx specdojo register build --project <project-id>
```

利用者が「何から始めればよいか」と尋ねたら、解決したい課題を `issue`、決めたいことを `decision`、やることを `todo` として起票することを勧める。成果物カタログや schedule は、扱う成果物が定まってから広げる。

## 手順

### 1. 状況を読む（聞かない）

次を読み、すでに決まっている項目を把握する。ここでは利用者に質問しない。

- `npx specdojo config show` の内容（`current_project`・`projects`・`repos`・`catalog_path`・`external_projects`・`sync`・`register_sync`）
- 登録簿の一覧の起票の数と、開いている `todo` の内容（コードの変更を含むか）
- `.specdojo/specdojo.local.config.json` があるか
- `npx specdojo doctor` の出力。`[!!] notice <project-id>` の行（版を上げた後の移行のお知らせ）があれば、手順 2 の前に、`npx specdojo notice apply --project <project-id> --dry-run` で示す起票の中身を添えて、todo として起票するかを聞く。承認を得てから `--dry-run` を外して `--commit` で起票する。

### 2. 足りない項目だけを 1 問ずつ聞く

次の順に、答えが決まっていない項目だけを 1 問ずつ聞く。決まっている項目はとばす。1 問に複数の項目をまとめない。

1. 対象の project: `config init` で決めた project の ID と名前で合っているか。複数あるときは `current_project` をどれにするか。
2. プロダクトのリポジトリ: 開いている `todo` にコードの変更が含まれるのに `repos` が無いときに聞く。名前（`project` は予約名で使えない）とパスを聞く。パスにリポジトリがあることを確かめてから次へ進む。無いリポジトリを宣言すると設定の読み込みがエラーになる。
3. ブランチの流れ: 2 のリポジトリごとに聞き、「ブランチの流れから統合先を決める」で `integration_branch` と `integration_strategy` を決める。
4. worktree での準備: 依存の導入（`setup.install`）と生成物の build（`setup.build`）を worktree ごとに行うか。
5. 人ごとのパスの違い: 2 のパスが人によって違うなら、共有の設定には代表のパスを書き、各自の違いは `.specdojo/specdojo.local.config.json` で差し替える。ローカル設定は各自が書くもので、commit しない。
6. 成果物カタログ: 扱う成果物が定まっている場合に限り、`catalog_path` を足して `catalog scaffold` へ進むか聞く。定まっていなければ聞かずに、後で広げられることだけを伝える。
7. 別の project: 別の project の登録簿へ起票するか（`external_projects`）、チームで登録簿を同期するか（`sync`）。
8. agent への委任: `exec run` で agent に任せるか。provider の設定・agent の名簿・`exec-defaults.yaml` は `npx specdojo config scaffold --provider <name>` か `init` の再実行で整えることを案内する。この skill では書かない。

### 3. ブランチの流れから統合先を決める

プロダクトのリポジトリのブランチの流れを、git flow・GitHub flow・そのほかから選んでもらう。分からなければ、`git -C <path> branch --list` の結果を示し、`develop` があるかを手がかりに確かめる。答えから次のように決める。

| ブランチの流れ                             | `integration_branch`                             | `integration_strategy`                                      |
| ------------------------------------------ | ------------------------------------------------ | ----------------------------------------------------------- |
| git flow                                   | `develop`                                        | ローカルで統合するなら `merge`（早送りだけを許すなら `ff`） |
| GitHub flow で `main` への PR を必須にする | `main`                                           | `branch-only`（runner は統合せず、PR は利用者が作る）       |
| GitHub flow でトピックのブランチへ統合する | トピックのブランチ名（例: `feature/<topic>`）    | `merge`                                                     |
| そのほか・決められない                     | 書かない（そのリポジトリの現在のブランチを使う） | 書かない                                                    |

- 根拠は `docs/ja/specdojo/guides/branch-workflow-guide.md` の「GitHub flow と git flow での `integration_branch` の選び方」である。表に当たらない運用は、このガイドを利用者と読んで決める。
- 決めたブランチがそのリポジトリにローカルにあることを、`git -C <path> branch --list <branch>` で確かめる。無ければ書かずに、ブランチを作るかどうかを利用者に聞く。
- トピックを run ごとに変える場合は、設定を書き換えずに `exec run --integration-branch <repo>=<branch>` で指定できることを伝える。
- 書かない場合は、`main` を出したまま run すると `main` へ統合されることを伝え、書くことを勧める。

### 4. 差分を示して承認を得る

書く前に、`.specdojo/specdojo.config.json`（必要なら `.specdojo/specdojo.local.config.json` も）の変更を差分の形で示す。差分には、足すキー・変えるキーと、それぞれを決めた答えを添える。承認を得てから書く。承認の後に内容を変えたら、示し直して承認を取り直す。

### 5. 書いて確かめる

書いた後に、次の 2 つを流す。

```bash
npx specdojo config show --project <project-id>
npx specdojo exec validate --project <project-id>
```

- `config show` で、`repos` の値と、どの値がローカル設定から来たかが答えのとおりかを確かめる。
- `exec validate` で、設定が読み込めて検証が通ることを確かめる。エラーが出たら、出力を示して直し、手順 4 から行う。
- 確かめた結果を利用者に示す。commit は本文の基本方針（現在のブランチを示し、対象ファイルとメッセージの承認を得る）に従う。ローカル設定は commit しない。

## してはいけないこと

- 承認の前に設定を書く。
- 利用者が答えていない項目を推測で書く。
- 一度に複数の項目を聞く。
- 認証情報・秘密鍵・`.env`・`secrets/` を読む。
