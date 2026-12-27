---
specdojo:
  id: specdojo:multi-repository-guide
  type: guide
  status: draft
---

# 複数リポジトリの運用ガイド

Multi-Repository Operation Guide

`repos` を宣言した project で、プロジェクトリポジトリとプロダクトリポジトリを1つのタスクとして変更・統合し、変更を追跡する手順を説明します。
リポジトリ名の例（`app1/`・`app1-specdojo/` など）と「プロジェクトリポジトリ」の定義は、[[specdojo:docs-structure-guide|ドキュメント構成ガイド]] の「別リポジトリ構成」に従います。

**対象読者**

- 別リポジトリ構成で exec のタスクを実行・統合・再開する開発者、運用者

**この文書で分かること**

- `repos` を宣言した project で exec が扱う範囲と、扱わない範囲
- `Refs:` と result による、プロダクトの変更と登録簿の項目の追跡
- リポジトリごとの worktree の配置、統合の順序、統合に失敗したときの状態と再開

**次に読む文書**

- `repos` の書き方と設定の検査は [[specdojo:specdojo-config-reference|specdojo.config.json リファレンス]] を参照してください。
- 隔離実行のコマンドと手順は [[specdojo:exec-worktree-guide|exec worktree運用ガイド]] を参照してください。

## 1. 現行実装の境界

`repos` を宣言した project では、exec がプロジェクトリポジトリと宣言したプロダクトリポジトリを1つのタスクとして扱います。現行実装が扱う範囲と、扱わない範囲は次のとおりです。

| 論点              | 現行実装の扱い                                                                                                          |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------- |
| worktree の隔離   | タスクごとに全リポジトリの worktree を作り、agent はプロジェクト worktree を `cwd` としてプロダクト worktree へ書き込む |
| 統合              | runner がリポジトリごとに commit し、宣言順のプロダクト、最後にプロジェクトの順で統合する                               |
| commit のスコープ | 変更ファイルと commit 対象をリポジトリごとに計算し、evidence にはプロダクト側を `<repo>:<path>` で記録する              |
| 親検証の実行場所  | `pipeline.parent_validations` の `{ id, repo }` で検証ごとにリポジトリを割り当てる                                      |
| 保護設定の検査    | 保護設定と Git 状態の検査を全リポジトリの worktree に適用する                                                           |

統合の事前検査に `git merge-tree --write-tree` を使うため、Git 2.38 以上が必要です。古い Git では、`exec run` と `exec resume` が agent を起動する前に、必要な版と今の版を示して止まります。`specdojo doctor` でも確かめられます。

条件が複数ある論点は次のとおりです。

- 編集対象の解決
  - `targets`・`paths` の `<repo>:<path>`（例: `app1:src/auth/token.ts`）を、プロダクトリポジトリのパスとして解決します。接頭辞の無い値は従来どおり解決します。
  - カタログの成果物が `<repo>:<path>` なら、schedule のタスクの `targets` も同じ形にします。
- 依存の導入
  - プロダクト worktree の作成時に、追跡されている `package-lock.json` ごとにプロジェクト側と同じ `npm ci` を実行します。
  - lock が無い場合は導入せずログに残します。`setup.install: false` のリポジトリと、再利用する worktree では導入しません。
- 型の解決
  - 宣言したリポジトリが SpecDojo 本体（型のディレクトリを持つ）なら、型と plan の資源を「利用リポジトリ → 本体の作業版 → npm 同梱」の順に解決します。
  - このとき plan の参照・`targets` は `<repo>:<path>` とし、grade の参考資料と対象は本体の作業版を使います。
- agent の書き込み
  - 書き込みの許可は、タスクのプロダクト worktree だけに追加します。provider ごとの渡し方は [[specdojo:specdojo-config-reference|specdojo.config.json リファレンス]] の「`repos`のキー」を参照してください。
  - review の段の claude は読み取りだけにします。
- Job と routine
  - 調べるリポジトリは、Job の最上位の `repo` で、宣言したリポジトリから選びます。
  - revision の入力はそのリポジトリの Git で解決し、checkpoint もそのリポジトリに属します。
  - 本体のテストは `orchestrator integration-tests --repo <name>` で、宣言したリポジトリの全件を流します。
  - 定期の grade は、宣言したリポジトリの成果物と型を `grade list` の `../<repo>/...` のまま渡します。

次の範囲は扱いません。

- `exec worktree commit` / `merge` によるプロダクト側の統合。分割コマンドはプロジェクト側だけを統合し、プロダクト worktree に変更が残るタスクは commit の前に停止します。プロダクト側を含めた統合は `exec run --worktree` で行います。
- npm 同梱の型（`node_modules/specdojo`）の編集。保守の plan は同梱の型を対象にできず、`kata eject` で利用リポジトリへ写すか、本体を `repos` に宣言して作業版を対象にします。
- プロダクト worktree の中での編集範囲の絞り込み。agent はプロダクト worktree 全体に書き込めます。runner は、追跡済みのファイルの変更・削除を `targets` の外でも commit します。新規ファイルを commit するのは、許された場所（`docs/`・`src/`・`tests/`・`tools/`・`scripts/`・`packages/`、追跡済みの最上位ディレクトリの配下、`targets` のパス）と最上位に置いたものです。それ以外の新規ファイルが残っていると（`tmp/` を除く）、統合の事前検査で止まります。保護設定の変更を検出したときも停止します。
- 宣言していないリポジトリの変更。`app1/` を agent のサンドボックス外から直接更新したり、手動の Git 操作で exec の管理外の worktree を作ったりしません。

`repos` を宣言しない project（同一リポジトリ構成を含む）の worktree の配置、commit、統合は従来と変わりません。

同一リポジトリ構成から別リポジトリ構成へ移すと、Job の checkpoint は古いリポジトリの revision を指したまま残り、次の Run の作成が止まります。Job に `repo` を書いた後、`specdojo job checkpoint seed <job-id> --carry-from <旧リポジトリ>` で新しい側の checkpoint を記録してから再開します。引数と未処理の変更の引き継ぎ方は [[specdojo:command-reference-exec|CLIコマンドリファレンス（exec）]] の `job` を参照してください。

## 2. result によるトレーサビリティ

プロダクト実装の変更を伴う項目では、登録簿の item ID をプロジェクト ID で修飾した `<project-id>:<item-id>`（例: `prj-0001:PJR-XXXX`）を履歴改変に依存しないトレースキーとし、
プロダクト側の commit message とプロジェクト側の result 本文の両方に記録します。登録簿の ID はプロジェクトの中でしか一意でないため、修飾しないと複数プロジェクトの構成やプロダクトリポジトリの履歴から所属を特定できません。result frontmatter は
scaffold の構造を維持し、独自キーを追加しません。

プロダクト側では、対象項目に対応する commit message の body 末尾に `Refs:` trailer を記載します。

```text
feat(auth): トークン失効処理を追加する

認証済み端末を紛失した場合に、利用者がセッションを失効できるようにする。

Refs: prj-0001:PJR-XXXX
```

`specdojo.config.json` の project に `repos` を宣言し、`exec run --register` で項目を統合する場合は、runner が次を自動で行います。

- プロダクト側の exec branch の commit と、統合先ブランチへの merge commit の両方に `Refs: <project-id>:<item-id>` を付けます。プロダクト側の merge commit には、遷移や agent 名などプロジェクト側の記帳を複製しません。
- プロジェクト側の merge commit の `Refs:` も同じ修飾形で付けます。
- 宣言順にプロダクトを統合した後、プロジェクトを統合する前に、リポジトリごとの統合先ブランチと commit snapshot を result 本文の末尾に「トレーサビリティ」の章として記録します。統合を再開した場合は同じ章を書き直します。

`repos` を宣言しない project では、プロダクト側の統合と trace 表の記録は行いません。プロジェクト側の merge commit の `Refs:` だけが修飾形になります。

プロジェクト側の result には、同じトレースキーとプロダクト側の参照を本文へ記録します。commit hash は特定時点の
スナップショットであり、主たる参照にはしません。Pull Request を使わない場合は `PR` を
`not applicable` とし、理由を添えます。runner がローカルで統合した行は、`PR` の列が `not applicable` になります。

```markdown
| trace key           | repository | integration branch | exec branch     | state     | PR             | commit snapshot                            | recorded at              |
| ------------------- | ---------- | ------------------ | --------------- | --------- | -------------- | ------------------------------------------ | ------------------------ |
| `prj-0001:PJR-XXXX` | `app1`     | `main`             | `feature/login` | merged    | #123           | `0123456789abcdef0123456789abcdef01234567` | 2026-10-01T00:00:00.000Z |
| `prj-0001:PJR-XXXX` | `app2`     | `release`          | `feature/login` | unchanged | not applicable | not applicable (no changes)                | 2026-10-01T00:00:00.000Z |
```

次の規則で運用します。

- `Refs:` の値は `<project-id>:<item-id>` とし、item ID は登録簿の ID と完全一致させます。表示名や一時的な branch 名をトレースキーに
  しません。1 つの commit が複数の項目に関わる場合は、`Refs:` を項目ごとに 1 行ずつ書きます。
- プロダクトリポジトリから参照される project ID は、別々のプロジェクトリポジトリの間で重ならないよう、意味のある名前（例: `app1`）にします。
- squash merge で `Refs:` を残す方法は「rebase / squash merge 後の確認」に従います。
- PR を使う場合は、番号だけでリポジトリを特定できないため、result へ repository 名と PR 番号または
  URL を対で記録します。
- プロダクト側の commit snapshot は、意図する統合先ブランチが実装変更を含んだ直後の40文字の完全長 hash と
  します。merge commit が作られた場合はその merge commit、fast-forward または squash merge の
  場合は統合後の先端を記録します。統合する変更が無かったリポジトリは `not applicable (no changes)` とします。
- 記録と確認の時期は、誰が統合するかで変わります。どちらの場合も、プロダクト側への統合が未完了なら PR や hash を
  推測で記録しません。
  - runner が統合する場合（`merge`・`ff`）: runner がプロダクトとプロジェクトを続けて統合し、`Refs:` と commit snapshot も
    記録します。利用者は run の後、項目を close する前に、result の「トレーサビリティ」と `Refs:` を確かめます。
  - 手で統合する場合: プロダクト側の統合成功後、プロジェクト側の result と成果物を統合する前に行います。
- `integration_strategy: branch-only` のプロダクトは例外で、未統合と記録したままプロジェクト側を先に統合します。
  PR が統合された後に、最終 hash と PR 番号または URL を確認して result へ追記します。
- 文書のみの項目でプロダクト側の変更がない場合は、`product change: not applicable` とその理由を記録します。
- 過去の commit の `Refs: PJR-XXXX`（修飾なし）は書き換えません。検索するときは修飾形と修飾なしの両方を対象にします。

### 2.1. rebase / squash merge 後の確認

rebase や squash により commit hash は変わるため、統合後の commit message にトレースキーが残って
いることを完了条件として確認します。

1. rebase 後は、書き換え後の各対象 commit の message を確認します。commit をまとめた場合は、残った
   commit の body 末尾に `Refs: prj-0001:PJR-XXXX` があることを確認します。
2. squash merge では、最終 commit message を確定する画面またはコマンドで `Refs: prj-0001:PJR-XXXX` を
   明示的に残します。GitHub では「Pull request title and commit details」を選ぶなど、`Refs:` の行が残る
   設定にします。ただし自動連結には依存せず、確定する前に行があることを確かめます。
3. 統合後のプロダクトリポジトリで次を実行し、統合先ブランチから到達可能な commit が表示されることを
   確認します。

   ```bash
   git log <target-branch> --grep='^Refs: prj-0001:PJR-XXXX$' --format='%H %s'
   ```

4. 表示された最終 hash と PR 番号または URL を result へ記録します。対象 commit が表示されなければ、統合の方法に応じて
   次のように扱います。
   - 手で統合する場合: プロジェクト側を統合せず、プロダクト側のトレースキーを是正します。
   - runner が `merge`・`ff` で統合した場合: プロジェクト側も統合済みのため、項目を close せずに原因を確かめます。
     共有済みの履歴は書き換えず、足りない行は以後の commit で補います。
   - `branch-only` の場合: プロジェクト側が先に統合されているため、PR の統合後にこの確認を行い、足りない行は以後の
     commit で補います。

修飾形を導入する前の履歴も含めて検索する場合は、修飾なしの `Refs: PJR-XXXX` も対象にします。修飾なしの ID は別のプロジェクトの同じ ID にも一致し得るため、表示された commit がどのプロジェクトの項目かを result や期間で確かめます。

```bash
git log <target-branch> -E --grep='^Refs: (prj-0001:)?PJR-XXXX$' --format='%H %s'
```

この確認により、rebase や squash で hash が変わっても item ID からプロダクトの到達可能な履歴を検索
できます。PR は squash 後の commit とレビュー経緯を結ぶ補助参照、hash は確認時点を固定する補助値
です。

merge の方式ごとに、`Refs:` と記録した SHA の残り方は次のとおりです。

| merge の方式 | `Refs:`（プロダクト → プロジェクト）                                                                     | 記録した SHA（プロジェクト → プロダクト）                 |
| ------------ | -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| merge commit | 残る                                                                                                     | 統合先の祖先として残る                                    |
| rebase merge | exec branch 上の commit の `Refs:` は残る。runner の merge commit は直線化で落ちる                       | SHA が変わると先祖ではなくなる                            |
| squash merge | GitHub の設定次第。「Pull request title」だけでは消え、「Pull request title and commit details」なら残る | 統合先の祖先ではなくなる。GitHub では PR の参照から辿れる |

### 2.2. 逆参照の範囲

別リポジトリ構成は SpecDojo の状態遷移や実行記録をプロダクトの履歴から分離しますが、プロダクトの変更理由を
登録簿へ結び直す最小限の逆参照として、commit message の `Refs:` trailer は必須とします。プロダクトの
ソースや設定ファイルへの ID 追記、SpecDojo の遷移 commit の複製、2つのリポジトリの原子的な統合は求めません。
履歴を汚さない範囲を commit message 1行に限定し、履歴改変後の追跡可能性を優先します。

### 2.3. 既存の hash 記録の移行

既存 result にプロダクト側の commit hash だけが記録されている場合は、次にその項目を再開または監査するときに
移行します。

- hash が統合先ブランチから到達可能なら、対応する item ID、repository 名、PR 番号または URL を
  result 本文に追記します。共有済み commit の message は書き換えず、以後の関連 commit に
  `Refs:` trailer を適用します。
- hash が到達不能でも PR から最終 commit を特定できるなら、旧 hash を履歴として残し、最終 hash と
  PR 参照を追記します。
- hash と PR のどちらからも対応を確定できない場合は、推測で置換せず「未解決の旧 hash」と記録し、
  item ID、変更内容、期間を使った履歴調査を残課題にします。

移行のために共有済みのプロダクトの履歴を rebase、amend、force-push しません。

## 3. 複数リポジトリの worktree と統合順序

`repos` を宣言した project では、同じ task ID の下にリポジトリごとの worktree を作ります。プロジェクトリポジトリの worktree は予約名 `project`、プロダクトリポジトリの worktree は宣言した `name` のディレクトリに置きます。

```text
app1-specdojo-worktrees/
└── <task-id>/
    ├── project/   # app1-specdojo の worktree（agent の cwd）
    ├── app1/      # app1 の worktree
    └── app2/      # app2 の worktree（宣言した場合）
```

各 exec branch は、プロジェクト側が現在の統合先から、プロダクト側が `integration_branch`（省略時はそのリポジトリの現在のブランチ）の先端から作ります。名前は、プロジェクト側が `exec/<project-id>-<task-id>`、プロダクト側が既定で `feature/<topic>` です（`repos[].branch_template` で変えられます）。プロダクトの統合先は run の開始時に記録し、途中や再開までに主 checkout のブランチや設定が変わっても、記録した統合先へ統合します。agent はプロジェクト worktree を作業ディレクトリとし、プロダクト worktree の絶対パスを環境変数 `SPECDOJO_REPO_<NAME>` で受け取ります。provider ごとの書き込み許可は runner が起動引数へ付け足します。

統合は次の順序で行います。

1. 全リポジトリで commit 対象を commit し、`merge`・`ff` のリポジトリでは統合の可否、`branch-only` では exec worktree に未 commit の変更が無いことを事前に検査します。1つでも検査に失敗したリポジトリがあれば、どのリポジトリも統合しません。
2. 宣言順にプロダクトを処理します。`repos[].integration_strategy` が `merge`（既定）の場合は exec branch を統合先ブランチへ merge commit で、`ff` の場合は早送りだけで統合し、`branch-only` の場合は merge せず exec branch を保持します。
3. register 項目では、commit への `Refs:` の付与と result への記録を「result によるトレーサビリティ」のとおりに行います。`branch-only` は未統合と明示し、統合先の snapshot と PR は `not applicable` とします。
4. プロジェクトの exec branch を `app1-specdojo/` の統合先ブランチへ統合します。
5. 処理成功後に全リポジトリの worktree を撤去します。`merge`・`ff` の exec branch とプロジェクトの exec branch は削除し、`branch-only` の exec branch は変更の有無によらず残します。

プロダクトを先に処理することで、その処理をプロジェクト側の統合成否から切り離します。プロジェクト側の記帳（`review` への遷移と result）は、全プロダクトが merge 済み・変更なし・`branch-only` の保持のいずれかになった後に統合先へ入ります。`review` は SpecDojo のタスク成果を確認する段階であり、プロダクト側の PR が merge 済みであることを意味しません。

PR レビューを必須にするプロダクトは `"integration_strategy": "branch-only"` を選びます。保持された branch の push・PR 作成・片付けと、同じ項目を新規実行するときの扱いは [[specdojo:specdojo-config-reference|specdojo.config.json リファレンス]] の「`repos`のキー」を参照してください。

## 4. 複数リポジトリの統合の失敗と再開

統合が途中で失敗した場合、失敗位置より前のリポジトリは統合済みのまま残り、失敗位置から後ろは統合しません。Git は複数リポジトリの原子的な更新を持たないため、runner は統合済みの範囲を巻き戻さず、リポジトリ別の状態を記録して失敗位置から再開します。

| 失敗箇所                 | 統合状態                                     | 項目・タスクの状態と再開の扱い                                                               |
| ------------------------ | -------------------------------------------- | -------------------------------------------------------------------------------------------- |
| 事前検査                 | 全リポジトリが未統合                         | 登録項目を `waiting`、schedule のタスクを `blocked` とし、原因を解消してから統合段を再開する |
| n 番目のプロダクトの統合 | 1〜n-1 番目のプロダクトだけ統合済み          | 状態は同上。統合済みのプロダクトを飛ばして n 番目から再開する                                |
| プロジェクトの統合       | 全プロダクトが統合済み、プロジェクトは未統合 | 状態は同上。プロダクトを再統合せずプロジェクトの統合だけ再開する                             |

- リポジトリ別の状態（`pending` / `merged` / `unchanged` / `branch-only` / `failed`）は、run の `pipeline-state.json` の `stages.integrate.repos` に記録します。失敗の詳細は同じ run の `integrate.log` に残ります。
- `block_reason` には、失敗したリポジトリ、統合済みのリポジトリ、未統合のリポジトリを記録します。
- 失敗後も全リポジトリの worktree と exec branch を保持します。原因を解消した後、登録項目は `exec run --register <item-id> --worktree --resume`、schedule のタスクは `exec resume --task <task-id>` で統合段から再開します。agent は再実行しません。
- 再開の前に、runner は未統合のリポジトリにだけ統合先の最新を取り込みます。`stages.integrate.repos` で統合済み（`merged` / `unchanged`）または方式が `branch-only`・`ff` のプロダクトは取り込まず、exec branch に merge commit を作りません。`--resume-from executor` で executor からやり直す場合は、`unchanged` のプロダクトにも取り込みます。
- `ff` のプロダクトは、統合先が先に進んで早送りできずに止まった場合、利用者が exec branch の履歴を整理してから再開します。詳細は [[specdojo:specdojo-config-reference|specdojo.config.json リファレンス]] の「`repos`のキー」を参照してください。
- 再開時は、統合先へ取り込み済みのプロダクトを merge し直さず、最初の統合で作った merge commit を result の trace 表へ記録します。

`branch-only` の保持はそのリポジトリの処理完了とします。これを除き、一部のリポジトリだけが統合済みの状態は完了ではないため、`review` へ進めません。統合を打ち切る場合、統合済みのプロダクトの変更を残すか revert するかは、通常の統合後の判断として人が決めます。自動的に履歴を巻き戻しません。
