---
specdojo:
  id: sysd-execution-security
  type: architecture
  status: draft
  rulebook: specdojo:sysd-rulebook
  part_of:
    - sysd-index
  based_on:
    - nfr-security-safety
    - sf-execution-guard
    - sysd-agent-settings
---

# 実行の守りの設計

agent を無人で動かす実行で、runner が agent の出力を統合の前に確かめて止める仕組みと、その理由を定める。要件（`nfr-sec-001`〜`nfr-sec-018`）・守り（`G-01`〜`G-14`）・テスト・コードの対応と、残る弱点の種類もここに集める。

## 1. 目的・適用範囲

対象は、[[sf-execution-guard|システム化機能（実行の守り）]] が定める守りの実現方法である。守りの時点・対象・止まる条件・表示・再開は同書を正本とし、本書は「なぜその形にしたか」「どのコードとテストが担うか」「何が残るか」を扱う。利用者は、守りの実装とテストを変える開発者、受入条件と契約のテストを設計する QE、例外の承認を判断する PO である。

| 区分   | 範囲                                                                                                                                                                                                                                   |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 対象   | runner と SpecDojo のコマンドが行う、起動の値の検証、環境の隔離、各試行の前後の比較、commit の前の再検査、Git を流さない状態、止めた記録                                                                                               |
| 対象外 | agent のプロセスを閉じ込めること（実行環境の受け持ち）、provider 別の許可の設定（[[sysd-agent-settings\|エージェント実行・共通設計]] と子設計）、親検証に入れる検査の選択（利用者）、対話型オーケストレーターの push（`guarded-push`） |

委譲先は次のとおりとする。

- 必須・禁止の規則: [[sysd-cross-cutting-policy|システム設計横断ルール]] の `scp-SEC-001`・`scp-SEC-002`・`scp-GIT-004`。本書へ写さない。
- 保護対象の一覧、止める変化と止めない変化の細目: 本書の「守りごとの設計」と、実装の固定の定義。利用者が選ぶ設定は [[specdojo:exec-config-guide|exec設定ガイド]]。
- 止まった後の手順: [[specdojo:exec-operation-guide|exec運用ガイド]]。

照合した実装は、0.23.0 に向けた `cli` のブランチ（2026-12-29）である。テストは、ファイルとケース名を読んで対応を取った。合否は親検証と受入条件で判定し、本書の対応表は実施済み・合格済みを表さない。

## 2. 設計方針・採用理由

受け持ちの分担と守りの 4 種類（A〜D）は [[prj-0001:pjr-k34b-agent-guard-responsibility-and-criteria|PJR-K34B]] の決定で、[[nfr-security-safety|機密性・安全性要件]] の「受け持ちの分担」に従う。その上で、次の方針を採る。

| 方針                                             | 採った理由                                                                                                                                                                           | 採らなかった形と境界                                                                                                                                                                                                                                            |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| agent の終了の後に、前後を比べて止める           | SpecDojo は agent のプロセスを閉じ込めない。provider ごとに許可の粒度が違い、書き込みの時点で止める共通の手段が無い。比較は provider に依らず同じ条件で働く                          | 書き込みの時点での拒否は provider の許可の設定に任せる。実行中に起きて戻せないことは、この形では防げない                                                                                                                                                        |
| 比較の入力に、provider の許可の設定を使わない    | 許可の設定は agent が早く知るための既定値で、agent が書ける場所にもある。判定に使うと、設定の書き換えで守りが変わる                                                                  | provider の設定は第一層として残し、守りの本体にしない                                                                                                                                                                                                           |
| 保護対象と比較の定義を、コードの固定の定義に置く | 設定ファイル・引数・環境変数から変えられると、agent や取り込んだ文書の指示で解除できる（`nfr-sec-007`）                                                                              | リポジトリごとの追加・除外の設定は置かない。必要な変更は申し送りと、agent の実行の外での適用で扱う                                                                                                                                                              |
| Git を流す前に、ファイルだけを読んで確かめる     | Git は設定に書かれたコマンドを起動する。agent が設定や `.git` の指す先を変えた後に Git で比べると、比べる操作そのものが agent の指定したコマンドを動かす                             | Git を使う比較（保護対象の差分、参照、stash など）は、置き場と設定が変わっていないと分かった後に行う                                                                                                                                                            |
| 見つけた後は、その run では Git を流さない       | 止めた理由の記録や後片付けにも Git を使うため、止めただけでは `nfr-sec-002` を満たせない。子のプロセスへも引き継ぐ                                                                   | 親のプロセス、並行する run、人の操作には及ぼさない。プロセスをまたぐ排他は持たず、各 run の比較に任せる                                                                                                                                                         |
| 並行の作業が普通に行う変化は止めない             | branch・tag・stash・hook・共有の設定は全 worktree が共有する。前後の差だけで止めると、並行の run と人の操作で止まり続け、守りを外す動機になる                                        | 見分けは前後の状態と Git の記録に依るため、見つけられない変更と、agent でなくても止まる操作が残る（「残る弱点」）                                                                                                                                               |
| 止めた記録は runner が書く                       | 止まるのは agent の記入を待たない時点で、agent の遵守に任せると記録が空のまま残る。記録は commit されるため、認証情報を含みうる値は伏せる（`nfr-sec-018`）                           | 変更の理由と、変更の後に要る検証は機構では復元できない。agent の記入の有無だけを示す                                                                                                                                                                            |
| commit の前に、もう一度確かめる                  | 各試行の比較は試行ごとの差を見る。段をまたいで残った変更、agent 自身の commit、登録簿の edit の除外リスト方式は、commit の対象を決める時点でないと確かめられない                     | runner が commit する in-place の登録簿の run と、worktree で流す job の親では、その commit の前に範囲と昇格を確かめる。判定は worktree の commit と同じ関数を使い、経路ごとに持たない。runner が commit しない in-place の実行は、人が差分を確かめる前提とする |
| commit と統合の直前に、Git の設定を比べ直す      | agent を待たない処理（親検証、hook、統合のロックの待ち）の間に、並行する run が共有の設定を変えることがある。比べる相手は、run のプロセスが最初の agent を起動する前に読んだ値とする | 「最後に取った状態」とは比べない。親検証の間の変化を、後から起動する reporter の前の読み取りが取り込み、気づけなくなるため。再開した run は、再開の時に読み直す                                                                                                 |

## 3. 責務分担・境界

| 構成要素                       | 責務                                                                                                                                                                                     | 責務外                                                                  | 参照する SSOT                                                                              |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| runner（agent の起動の各経路） | 各試行の前に状態を取り、終了の直後に決まった順で比べ、止めたら後の段を起動しない                                                                                                         | 段の状態・退避・再開の仕組み（[[sf-task-execution\|タスク実行]]）       | `src/exec/run/agent.ts`、`src/exec/run/in-place.ts`、`src/exec/trial-core.ts`              |
| 保護対象の設定の比較           | 保護対象のパスの判定、前後の内容の比較、既知の生成物の除外                                                                                                                               | 保護対象の一覧を設定で変えること                                        | `src/exec/agent-protected-config.ts`、横断ルール `scp-SEC-002`                             |
| Git の状態の比較               | `.git` の指す先、global と共有の設定、`HEAD`・参照・stash・hook・index の印の比較と、止めない変化の見分け。commit と統合の直前の、設定の比べ直し                                         | remote 追跡の参照、system の設定                                        | `src/exec/agent-git-state.ts`、`src/shared/git-pointer.ts`、横断ルール `scp-GIT-004`       |
| Git の起動                     | リポジトリ固有の環境変数の除去、監視コマンドの無効化、Git を流さない置き場での不起動                                                                                                     | shell と npm script が直接起動する Git（呼び出しの境界で隔離する）      | `src/shared/git-environment.ts`、`src/shared/git.ts`                                       |
| worktree の commit             | 保護対象の再検査、commit の範囲、`ready` への昇格の確かめ                                                                                                                                | 統合の順序と競合の扱い（[[sysd-critical-flows\|重要フロー]]）           | `src/exec/worktree-ops-commit.ts`                                                          |
| in-place の commit             | 登録簿の run で runner が commit する前の、commit の範囲と `ready` への昇格の確かめ。起動の前からあった利用者の変更を除く                                                                | runner が commit しない in-place の実行の差分の確認（人）               | `src/exec/run/register-inplace-guards.ts`、`src/exec/run/register-core.ts`                 |
| job の commit                  | worktree で流す job の親が、job の出力と review の記録を commit する前の、Git の設定の比べ直し、commit の範囲、`ready` への昇格の確かめ。範囲は、起動の前に親が読んだ Job 定義から決める | job の中でコマンドが起動した run の commit（その run の守りが確かめる） | `src/exec/run/job-commit-guards.ts`、`src/exec/run/job.ts`                                 |
| 止めた記録                     | 機構名・対象・理由と、提案差分または次の操作を result の申し送りへ書く。job の親は job の実行の記録へ理由を書く。認証情報を含みうる値を伏せる                                            | 提案差分の適用（`exec handoff apply`。人の確認の後）                    | `src/exec/protection-handoff.ts`、`src/exec/protected-diff-redaction.ts`、`src/job/job.ts` |
| 親検証                         | 固定の一覧にある ID のコマンドだけを、Git の環境を隔離して起動する                                                                                                                       | agent の書いたコードを実行しないこと（`nfr-sec-ex-001`）                | `src/exec/parent-validation.ts`                                                            |
| provider の許可の設定          | 誤操作と近道を減らし、保護対象への書き込みを agent に早く知らせる                                                                                                                        | 守りの判定                                                              | [[sysd-agent-settings\|エージェント実行・共通設計]] の子設計                               |
| 実行環境と利用者               | agent が読める・書ける・送れる範囲、親検証に入れる検査、提案差分と push の承認                                                                                                           | -                                                                       | [[nfr-security-safety\|機密性・安全性要件]] の「SpecDojo が守らない範囲」                  |

## 4. 全体構成・主要フロー

守りは 1 つの常駐の仕組みではなく、agent を起動する各経路と commit の経路が、同じ関数を決まった順で呼ぶ形である。状態は run のプロセスのメモリと、子へ渡す環境変数（`SPECDOJO_REFUSED_GIT`）だけに持ち、ファイルへ永続化しない。再開した run は前の run の状態を持たないため、`G-14` はファイルの配置だけから判定する。

```text
起動の前
  G-01 名簿の値の検証（読み込みの時と、展開の直前）
  G-09 Git を流さない置き場があれば、agent を起動しない
  前の状態を取る（保護対象の設定、Git の状態。agent が使う全リポジトリ）
agent の試行（G-02 環境の隔離、G-03 監視コマンドの無効化のもとで起動）
終了の直後（失敗・時間切れ・利用上限でも行う）
  G-04 .git の指す先        ── Git を流さず、ファイルだけを読む
  G-05 global と共有の設定  ── 設定を読むコマンドだけを、起動の前に記録した置き場で流す
        └ 変化あり → その範囲で Git を流さない。残りの比較をせずに止める
  G-06 保護対象の設定
  G-07 review の読み取り専用（review の段だけ）
  G-08 Git の状態
        └ どれかで変化あり → 止める。親検証・reporter・commit・統合を起動しない
親検証 → reporter
commit の前（worktree の commit、in-place の登録簿の run で runner が行う commit、job の親が行う commit）
  G-13 Git の設定の比べ直し ── 変化あり → Git を流さずに止める
  G-10 保護対象の再検査（worktree だけ。未 commit の変更と、exec ブランチの commit 済みの差分）
  G-11 commit の範囲
  G-12 ready への昇格
commit
統合の前（統合のロックを取った後にも行う）
  G-13 Git の設定の比べ直し
統合
後のコマンド（再開・commit・統合・片付け）
  G-14 task の worktree を探す時に、.git の指す先を確かめる
```

- **順序の理由**: `G-04`・`G-05` を最初に置くのは、後の比較が流す Git に、agent の書いた設定を読ませないためである。`G-06` を `G-08` より前に置くのは、申し送りに提案差分を残す価値が高い変化を先に示すためである。commit の前で `G-13` を最初に置くのは、`G-10`〜`G-12` が流す Git に、変わった設定を読ませないためである。
- **適用する経路**: worktree の実行、in-place の実行、`exec trial`、`exec worktree agent`、worktree で流す job。job は子のプロセスが `G-04`〜`G-08` を行い、親のプロセスは、子の終了の後に `G-04`・`G-05` を、job の出力と review の記録の commit の前に `G-13`・`G-11`・`G-12` を、統合の前に `G-13` を行う。
- **永続化点**: 止めた記録は result の申し送り（result を持たない `exec trial` は evidence、job の親は `job-run.json` の最後の試行の `reason`）に残る。worktree での範囲の外の変更は `integrate.log` にも残る。`G-14` は標準エラーだけに示し、ファイルへ残さない。前の状態そのものは残さない。

## 5. 守りごとの設計

止まる条件は仕様の「守りの一覧」を正本とし、ここでは採った理由・止めない変化・残る範囲だけを示す。「残る範囲」は種類までにとどめ、細目は本章の後半にまとめる。

| 守り   | 採った理由                                                                                                                                      | 止めない変化                                                                                                                               | 残る範囲                                                                                                                                                                                                                                                 |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `G-01` | 名簿の値は起動コマンドへそのまま展開される。書き込みの境界（保護対象）だけに頼らず、読み込みと展開の 2 か所で型を確かめる                       | なし                                                                                                                                       | 展開の直前の再検証は、コマンドへ埋める名前（`nickname`）だけである。ほかの値は読み込みの時の schema の検証に依る                                                                                                                                         |
| `G-02` | 親から継いだ Git の環境変数は、Git の対象を別の置き場へ向ける。`.env` は ignore 済みで、変更の一覧にも保護対象にも出ない                        | 止めない（渡さない・取り込まない）                                                                                                         | shell と npm script が直接起動する Git は、静的な検査の外である                                                                                                                                                                                          |
| `G-03` | 共有の設定は全 worktree に効き、止めた理由を記録する Git でも読まれる。環境変数からの設定は設定ファイルより優先される                           | 止めない（無効にする）                                                                                                                     | 無効にするのは監視のコマンドのキーだけである。コマンドを指すほかのキーは `G-05` で止める                                                                                                                                                                 |
| `G-04` | `.git` を向け直すと、次の Git が別の置き場の設定を読む。Git で確かめると手遅れになるため、ファイルだけを読む                                    | なし                                                                                                                                       | 比べるのは、agent が使うと runner が知っている作業ツリーだけである                                                                                                                                                                                       |
| `G-05` | global と共有の設定は、Git が起動するコマンドを選ぶ。保護対象の比較より前に、設定を読むだけのコマンドで比べる                                   | 並行の作業が普通に行う設定の追加と削除、表示用の値、Dev Container のつなぎ直しによる決まった形の値                                         | 止めない形に装った変更は見つけられない。設定が指す外のファイルの中身と system の設定は比べない                                                                                                                                                           |
| `G-06` | runner と hook が起動するものと、次の agent の許可を、どの provider でも同じ条件で守る。内容で比べるため、ignore 済みの手元の設定も対象にできる | 起動の前からあって変わらない手元の設定、固定の一覧にある既知の生成物                                                                       | 一覧は分かっている経路を並べたもので、網羅ではない。依存の中の依存と、探さないと決めたディレクトリの中は比べない                                                                                                                                         |
| `G-07` | review の agent は成果物を変えない。provider によっては書き込みをパスで絞れないため、product のリポジトリの変更の一覧を前後で比べる             | 起動の前からあった変更                                                                                                                     | project のリポジトリでの review の変更は、この守りでなく `G-11`（許可リスト）が止める                                                                                                                                                                    |
| `G-08` | 統合先に入る commit を runner のものだけにする。参照・stash・hook は共有のため、Git の記録で agent の操作と並行の作業を見分ける                 | 別の worktree の commit、参照の作成、runner の統合、同じ内容の hook の入れ直し、stage の内容                                               | 記録を装った移動、参照の作成と削除、別の worktree の中での操作は見つけられない。人の操作で止まる場合がある                                                                                                                                               |
| `G-09` | agent は自分で Git を起動し、親検証の中の Git は SpecDojo から見えない。流さない置き場では、起動そのものをやめる                                | なし                                                                                                                                       | 及ぶのは、変化を見つけた run とその子だけである                                                                                                                                                                                                          |
| `G-10` | 各試行の比較は試行ごとの差だけを見る。agent 自身の commit と、再開をまたいで残った変更を、統合の直前に確かめる                                  | 人の実行（`execution: human`）                                                                                                             | in-place の実行には、この時点が無い（`G-06` と `G-08` の `HEAD` が同じ変化を各試行で止める）                                                                                                                                                             |
| `G-11` | 書き込みをパスで絞れない provider でも、統合に入る範囲を plan で決める。範囲は agent の起動の前に runner が commit した plan から読む           | 登録簿の edit と、job の command・edit の出力の、除外リストに当たらない変更。人の schedule のタスク。in-place では、起動の前からあった変更 | 登録簿の edit は、個票の範囲の外というだけでは止まらない。個票の確認と review で確かめる。job の出力は、追跡済みのファイルの変更というだけでは止まらない。job の宣言（`task.paths`）は調べる対象も指すため許可リストにせず、統合の前の review で確かめる |
| `G-12` | `ready` は人の承認の記録である。agent 自身の commit は `G-08` が止めるため、runner の commit の前で止める                                       | 人の実行、`docs/` の外、もとから `ready` のもの。job では、`ready` で生成される run の plan・result と派生ビュー                           | job の中でコマンドが自分で commit した昇格は、親の commit の対象に現れない。その commit を作った run の守りと、統合の前の review で確かめる                                                                                                              |
| `G-13` | agent を待たない処理（親検証・commit・統合）の途中で、並行する run が変えた設定に気づくため                                                     | `G-05` と同じ                                                                                                                              | hook・branch・tag・stash と、commit や統合の Git が動いている間の変化は比べ直さない。比べる相手を持たない経路（「残る弱点」）は比べ直さない                                                                                                              |
| `G-14` | 再開した run は前の状態を持たない。worktree の `.git` が元の置き場の直下を指すことを、ファイルの配置だけで確かめる                              | なし                                                                                                                                       | in-place の実行には適用しない。設定の変化（`G-05` に当たるもの）は、後のコマンドでは確かめない                                                                                                                                                           |

### 5.1. commit の範囲の決め方

`workspace-write` は worktree 全域に書き込めるため、codex では「review agent が成果物を書き換える」「edit agent が `.github/` などタスク外ファイルを書き換える」ことを provider 側で防げません。この経路は runner の commit の範囲の検査で扱います。commit 対象は、schedule 由来の edit と、すべての review では mode 別の許可リスト方式とします。登録簿由来（`origin: register`）の edit は許可リストを使わず、`targets` を宣言していても除外リスト方式で commit します。`targets` 外の変更だけを理由には止まらないため、範囲は個票の確認と review で確かめてください。

| 由来・execution / mode                                  | commit を許可するパス                                                                                                                             |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| agent / review（schedule・register）                    | 対象 task の result と、その run の記録                                                                                                           |
| schedule の agent / edit                                | 対象 task の result、plan frontmatter の `targets` から解決した成果物パス                                                                         |
| schedule の human / edit                                | 対象 task の result、result frontmatter の `targets` から解決した成果物パス                                                                       |
| schedule の edit（maintenance / bootstrap 系 approach） | 上記に加え、型のディレクトリ（rulebooks / recipes / samples / templates）                                                                         |
| register の edit                                        | 除外リストに当たらない変更。除外の一覧と、新規ファイルで止まる条件は [[specdojo:exec-worktree-guide\|exec worktree運用ガイド]] の「commit」を参照 |

- agent の許可リスト外の変更が残っていれば、`commit-scope: integration blocked` と対象パスを標準出力と標準エラーへ出力し、commit・統合・通常の worktree 撤去を止めます。標準エラーの行は `commit-scope: integration blocked; paths=<対象パス>; <件数> non-target changes (worktree kept)` の 1 行です。対象パスと次のアクションを result の申し送り（機構名 `commit-scope`）と `integrate.log` に残し、worktree を保持します。再開時も同じ検査を適用します。human の schedule タスクは result による選択を維持します。
- commit 対象に `ready` への昇格が含まれていれば、`ready-promotion:` と昇格したパスを標準エラーへ出力して commit を止め、昇格したパスと次のアクションを result の申し送り（機構名 `ready-promotion`）に残します。human の実行では止めません。
- in-place で流す登録簿の run は worktree の commit を通りません。`--register-commit` で runner が commit するときは、commit の前に同じ 2 つを確かめます。範囲は register の edit と同じ規則（対象 run 以外の実行記録と、置いてよい場所の外の新規ファイル）で判定し、止めるときは `commit-scope: commit blocked; paths=<対象パス>; <件数> non-target changes (left in the working tree)` を標準エラーへ出力します。確かめるのは、agent の起動の後に生じた変更だけです。起動の前から作業ツリーにあった変更と、利用者が前から `ready` にしていた文書では止めません。止めた run は commit せず、項目を `waiting` にし、変更を作業ツリーに残します。`--register-commit` を付けない in-place の実行は、人が commit の前に差分を確かめる前提で、この確かめを行いません。
- worktree で流す job は、親のプロセスが job の出力を commit する前に、同じ 2 つを確かめます。範囲は、Job 定義の `task.mode` で次のとおり判定します。追跡済みのファイルの変更は、review のほかでは判定しません。止めるときの標準エラーの行は worktree の commit と同じで、親は result を持たないため、理由を job run の記録（`job-run.json` の最後の試行の `reason`）に残し、worktree を保持します。run の plan・result と、`generated` の下の派生ビューは、`ready` への昇格として扱いません。
  - `command`: register の edit と同じ場所に加え、実行記録の下と、`task.paths` が宣言するプロジェクトのリポジトリのパスの下に、新規ファイルを置けます。コマンドが起動した run の実行記録は、job の出力として扱います。
  - `edit`: `command` と同じです。ただし、ほかの run の実行記録の変更は範囲の外です。
  - `review`: その run の実行記録だけが範囲の中です。
- job の出力の review が、review の記録のほかを変えたときは、同じ `commit-scope: integration blocked` の行を標準エラーへ出力し、その変更を commit に入れず、verdict を `changed-during-review` にして統合しません。理由は job run の記録の `review.reason` に残ります。
- review の段が product のリポジトリを変えたときは、試行の終了の後に `review-product-write:` と変わったパス（`<repo>:<パス>`）を標準エラーへ出力して止め、変わったパスと次のアクションを result の申し送り（機構名 `review-product-write`）に残します。起動の前からあった変更では止めません。
- `bootstrap` と `*-maintenance` でも、成果物カタログ・schema・文書サイトの型のメニューを一括で許可しません。これらは他の成果物や親 runner の動作へ影響するため、明示された `targets` で解決できるファイルだけを commit 対象にします。対象外なら変更せず、変更理由・対象パス・提案差分・必要な検証を個票の対応結果（register タスクの場合）と executor 報告の `handoff` に書き、対象の見直しまたは別タスクで反映します。
- 既存の除外リスト（`plan.md` や対象 run 以外の実行記録等）は許可リストの内側でも引き続き適用します。
- agent の mode / approach / `targets` は worktree の **agent 起動前の HEAD 側** plan（CLI が checkpoint commit した版）から読みます。agent 前後の HEAD は runner が比較し、agent 自身の commit や checkout を検知した場合は統合前に block するため、許可リストの導出は改ざん耐性があります。
- human は plan を持たないため、HEAD 側 result の `execution: human`、mode、approach、`targets` から許可リストを導出します。human には敵対 agent が存在しないため、plan を独立した改ざん耐性境界にする要件は適用しません。
- `targets` の doc id は HEAD 側 doc-index でパスへ解決し、未登録の場合（未作成の新規成果物）は catalog（`dct-*.yaml`）が宣言するパスへフォールバックします。どちらでも解決できない id は `unresolved target doc id (no individual path; approach directory permissions still apply)` を出力し、その id による個別パスの許可は追加しません。approach が許可する型のディレクトリ内のファイルは、id の解決と独立して commit 対象になります。ディレクトリの許可もないファイルの変更は、上記の停止ガードの対象です。
- `retrofit` の `evidence_refs` は plan 本文へ読み取り専用の調査入力として展開されますが、`targets` や型のディレクトリの許可には変換されません。実装エビデンスへの変更は commit 対象外です。
- agent で HEAD に plan が無い場合、または human で HEAD に result が無い場合など、frontmatter から task 識別を復元できない場合も、除外リスト方式へフォールバックします。CLI 経由では正本となる plan / result を checkpoint するため、agent 側からこの分岐を誘発することはできません。
- この許可リストは SpecDojo が行う commit に効き、agent 自身の commit は `G-08` の比較でも止めます。配布する設定でも **agent 自身に `git commit` を許可しないこと**を全 provider 共通の前提にします。claude は settings の allow に `git add` / `git commit` を含めません（`-p` 実行では未許可ツールは自動拒否されます）、codex は共有 `.git` が worktree 外にあるため sandbox が書き込みを遮断します、opencode は `bash` の許可リストで塞ぎます。
- worktree 内をパス単位で制約しない provider（codex / copilot）への本命の対策であると同時に、claude / opencode に対しても provider 設定と独立した深層防御として機能します。provider 非依存の specdojo CLI 側実装です。

### 5.2. 保護対象と生成物の比較の細目

commit 許可リストだけでは、register 由来の除外リスト方式や、commit より前に親 runner が検証を起動する経路を守れません。そのため `src/exec/agent-protected-config.ts` の固定定義（`PROTECTED_DIRECTORY_PREFIXES` などが正本）で、次のパスを全 provider 共通の書き込み禁止対象にします。

#### 5.2.1. runner と hook が起動するもの（種類 A）

- `package.json`
- lefthook が自分で読む設定。`lefthook`・`.lefthook`・`.config/lefthook` と、それぞれに `-local` を付けた名前の、`.yml`・`.yaml`・`.json`・`.jsonc`・`.toml`。`.config` をリンクに替えることも含みます。人が置いた手元の `lefthook-local.yml` は、起動の前からあって変わらなければ止めません。`lefthook.yml` の `extends` が指すファイルは対象外です
- `.lefthook/**`、`.lefthook-local/**`（lefthook の設定が `scripts` で名指しした script の既定の置き場。`source_dir` で別の場所にした script は対象外）
- `tools/specdojo-*.mjs`、`tools/install-lefthook.mjs`（配布する `lefthook.yml` が呼ぶスクリプトと hook の導入。`tools/` のほかのファイルは対象外）
- `node_modules/**`。起動前後で内容を比較するのは、親検証と hook が起動する `node_modules/specdojo`・`node_modules/@specdojo`・`node_modules/.bin` と、agent の起動の前に、作業ツリーの直下の `package.json` が依存（`dependencies`・`devDependencies`・`optionalDependencies`・`peerDependencies`）に挙げていた package です。依存が持つ依存、入れ子の `package.json` の依存、`node_modules/.cache` などの cache は比べないため、そこにある plugin の差し替えは検知しません。リンクで入れた package は、リンクの指す先だけを比べます
- `.npmrc`（npm が読み込む設定）
- どの階層に置いても、`.remarkrc*`、`.prettierrc*`、`prettier.config.*`、`.markdownlint-cli2.*`、`.markdownlint.js`・`.cjs`・`.mjs`（入れ子の `node_modules` の中は対象外）。検査と整形の道具は、文書の場所から上へたどって設定を読み、設定に書かれたコードや plugin を実行します。規則の値だけを書く `.markdownlint.yaml` などは対象外です
- `commitlint.config.*`、`.commitlintrc*`
- `.husky/**`

#### 5.2.2. agent の許可・規則・起動の設定（種類 B）

- `.specdojo/**`。この中の `agent-members.yaml` は agent の identity・起動上書き・選択属性を含むため、agent が自身や他の agent の定義を書き換えられないようにする
- `.agents/` の `rules/**`・`skills/**`・`plugins/**`・`agents/**`・`sidecars/**` と、`hooks.json`・`mcp_config.json`・`plugins.json`・`agents.json`・`skills.json`・`rules.json`・`workflows.json`。`.agents/` のほかのファイルは対象外です
- `.agent/**`、`_agents/**`、`_agent/**`（Antigravity が `.agents/` と同じに読む別名）、`.gemini/**`
- どの階層に置いても、`.claude/skills/**`（入れ子の `node_modules` の中は対象外）。Claude Code は下の階層の skill も読み、skill には hook と許可を書けます
- `.claude/**`、`.codex/**`、`.opencode/**`、`.github/agents/**`、`.github/copilot/**`、`.github/hooks/**`、`.github/extensions/**`、`.github/skills/**`。手元の設定（`.claude/settings.local.json`、`.github/copilot/settings.local.json`）は hook と許可を書けるため、ignore 済みでも対象です。人が置いたファイルは、起動の前からあって変わらなければ止めません
- `AGENTS.md`、`CLAUDE.md`、`GEMINI.md`
- `.github/instructions/**`、`.github/copilot-instructions.md`（agent の規則の正本）
- `opencode.json`、`opencode.jsonc`、`.mcp.json`、`.github/mcp.json`、`.github/lsp.json`（provider が読み込む設定）

#### 5.2.3. 統合の後に広い権限で動くもの（種類 C）

- `.devcontainer/**`
- `.github/workflows/**`、`.github/actions/**`、`.gitlab-ci.*`、`.gitlab/ci/**`、`.circleci/**`、Azure Pipelines / Jenkins の設定

#### 5.2.4. 変更を確かめから隠せるもの（種類 C）

- どの階層に置いても、`.gitattributes`（入れ子の `node_modules` の中は対象外）。確認の差分を隠せるため保護します

`node_modules` を除き、保護するディレクトリと、その親の `.github`・`.agents`・`.gitlab` を、リンクかファイルに替えた場合も止めます。前からリンクだったディレクトリは、リンク先のファイルの変化を検知しないことがあります。

runner は agent の各試行前後でファイル内容を比較し、差分があれば親検証と reporter を起動せず block します。worktree の commit 前には Git status と exec branch の commit 済み差分を再検査するため、register の除外リスト方式や agent 自身による commit があっても merge されません。違反時は `agent-config-write:` と対象パスを標準エラーへ出力します。この定義は `exec-defaults.yaml` や member 設定から解除・拡張できません。

親検証の前のテストのコードの検査と、人による承認の設定は [[specdojo:exec-config-guide|exec設定ガイド]] の「親検証とテストのコードの検査」にある。この検査は `nfr-sec-ex-001` を解消しない。

上の禁止対象のうち次の既知の生成物は、リポジトリの ignore 規則にも一致する場合だけ除外します。一覧の正本は `src/exec/agent-protected-config.ts` の `GENERATED_PATHS` と `GENERATED_DIRECTORY_PREFIXES` です。

- `.specdojo/doc-index.json`（`index build` が再生成する）
- `.claude/worktrees/**`
- `.opencode/` の `.gitignore`・`package.json`・`package-lock.json`・`bun.lock`・`node_modules/**`（opencode が起動時に作る）

`.opencode/package.json` は、opencode が次の起動で導入に使う設定でもあります。除外するのは opencode が自分で書く分（`@opencode-ai/` の package の registry の版と、`name` などの説明の項目）だけで、`scripts`・`trustedDependencies`・ほかの依存などの残りは ignore 済みでも前後を比べます。`.opencode/` の lock ファイルと `node_modules/**` の中身は比べないため、人が置いた plugin や tool が読み込む package の差し替えは検知しません。

任意の ignore 対象を除外すると、agent が `.gitignore` と新規設定を同時に作って回避できるため、除外は固定の一覧に限定します。`.specdojo/specdojo.local.config.json` は ignore 済みでも設定なので保護します。判定には `git check-ignore --no-index` を使い、過去に追跡されていた worktree でも生成物として扱います。Git による判定が失敗した場合は、設定として働かない `.specdojo/doc-index.json` だけを除外し、ほかは保護側へ倒します。実際に block する対象は `agentProtectedConfigPaths()` で確定し、agent 前後の snapshot と commit 前の再検査はこの判定を共有します。`pm-members.yaml` は schema により人間だけを受け付ける通常成果物なので、この保護対象には含めません。

どの階層でも守る設定（`.prettierrc*`・`.gitattributes` など）の起動前後の比較では、本体の作業ツリーで動かすときに限り、起動の前から ignore 済みの最上位のディレクトリ（`tmp/` など）の中を探しません。大きいディレクトリで確認が遅くなることと、ほかの作業の書き込みで止まることを防ぐためです。どこを探さないかは agent の起動の前に決めるため、agent が `.gitignore` を変えても増えません。`docs/`、追跡するファイルを含むディレクトリ、`docs/**/generated/` のように下の階層で ignore したもの、起動の後にできたディレクトリは探します。探さないディレクトリでは、agent が置いた `.claude/skills/**`（`tmp/<dir>/.claude/skills/` など）も検知しません。Claude Code は、その階層のファイルを扱った時点で skill を読むため、本体の作業ツリーで in-place の実行をした後に、ignore 済みのディレクトリの下で Claude Code を使うときは、見覚えのない `.claude` が無いことを確かめてください。run の作業ツリー（linked worktree）ではすべて探します。本体の作業ツリーで動かすリポジトリでは、検査の対象の指定（`**/*.md` など）に ignore 済みの最上位のディレクトリを含めないでください。含めると、そこに置かれた設定を検査の道具が読み込みます。

### 5.3. Git の環境と状態の比較の細目

agentと親検証の子プロセスを起動する際は、`gitEnvironment()`で`GIT_DIR`、`GIT_WORK_TREE`、`GIT_COMMON_DIR`、index・object・replace関連のrepository固有環境変数を除去します。除去対象は`src/shared/git-environment.ts`の`GIT_LOCAL_ENV_VARS`を正本とします。Vitestの全3設定も共通setupを使ってtest module読込前に同じ変数をworkerから除去するため、Git hook経由で`npm test`が起動されても、テストfixtureはcwdの一時repositoryを参照し、linked worktreeのgitdirや共有configを参照しません。

Vitestの共通setupは、シェルから継承した`SPECDOJO_PROJECT`も除去します。これにより、オーケストレーターの対象projectがテストfixtureの設定に存在しなくても、unit・integrationのworkerとその子プロセスはfixture側の設定からprojectを解決できます。project選択を検証するテスト自身がsetupの後に設定する`SPECDOJO_PROJECT`は有効です。

TypeScriptのテスト・tool・本体コードが`spawnSync`、`spawn`、`execFileSync`、`execFile`でGitを直接起動する箇所は、AST検査により`gitEnvironment()`から作った`env`だけを許可します。`env: process.env`や単なる`env`プロパティは隔離済みとは扱いません。shell scriptとnpm scriptのGit起動はこのAST検査の対象外ですが、現状のhook経路はVitest setupを必ず通り、hookから直接Gitを起動するテスト用scriptはありません。今後その経路を追加する場合は、入口で`GIT_LOCAL_ENV_VARS`相当を除去する専用検査を追加します。

executor / reporter pipelineのexecutor promptは、commitとrepository設定を親runnerが所有することを明記し、`git commit`およびlocal / global / system configの変更（`user.name` / `user.email`を含む）を禁止します。fixture commitに使うテスト用identityはVitest workerと子プロセスの環境変数だけへ注入し、fixtureを含むrepositoryのlocal configへは書き込みません。

さらに`src/exec/agent-git-state.ts`が各agent試行の直前にagentのcwdから解決したGit状態を記録し、終了直後に比較します。branch・tag・stash・hook・local config・`.git/info`は全worktreeで共有し、global configは利用者ごとに1つのため、並行の作業（ほかのrun・runner・登録簿の同期・人の操作）が普通に変えるものは止めません。

| フィールド      | 止める変化                                                                                                                                                                                                           | 止めない変化                                                                                                                                                                                                                       |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `git-dir`       | `.git`の種類と中身、その指す先のGitディレクトリと共有ディレクトリの実体のパス、Gitディレクトリの`commondir`・`gitdir`・`config.worktree`の変化                                                                       | なし                                                                                                                                                                                                                               |
| `HEAD`          | agent worktreeのcommitとsymbolic refの変化                                                                                                                                                                           | 別worktreeのcommit                                                                                                                                                                                                                 |
| `local-config`  | `git config --local --includes --list`の出力を、順序と重複を保って比べた差分（`core.bare`などrepository動作に関わる変更、includeするファイルの中の値、起動前からあり終了後も残るbranchのupstreamの追加・変更・削除） | VS Codeが付ける表示用の`branch.*.vscode-merge-base`、runの間に作られた追跡branchの設定とbranchの削除に伴う設定の削除、remoteの追加、`gh`が既存のremoteに書く`remote.<name>.gh-resolved`                                            |
| `branches`      | 起動前からあるbranchの移動のうち、reflogの記録が右の形でないもの（`git branch -f`、ローカルへのpush、`git fetch <src>:<branch>`、メッセージのない`git update-ref`など）                                              | branchの作成・削除。branchをcheckoutしたworktreeの中のGitコマンド（commit・merge・pull・rebase・cherry-pick・revert・am・reset）による移動。runnerが`exec:`・`specdojo:`で始まるreflogを付けて行う統合と畳み込み                   |
| `tags`          | 起動前からあるtagの移動と削除                                                                                                                                                                                        | tagの作成（リリースやfetch）                                                                                                                                                                                                       |
| `stash`         | agent worktreeのbranchから積まれたstash（reflogが`WIP on <branch>:`または`On <branch>:`で始まるもの）                                                                                                                | ほかのbranchから積まれたstash、stashの取り出しと削除                                                                                                                                                                               |
| `hooks`         | hookの置き場（`git rev-parse --git-path hooks`で解決する共有の`.git/hooks`または`core.hooksPath`）の直下のファイルの追加・削除と、内容・実行権限の変化                                                               | `*.sample`と、hookの管理ツールが前のhookを退避した`*.old`の変化（Gitは名前が一致するファイルだけを起動する）、同じ内容での入れ直し（`lefthook install`など）、lefthookの実行ファイルのパスだけの変化（後の段落の条件を満たすもの） |
| `info`          | 共有の`.git/info/attributes`と`.git/info/exclude`の追加・削除と内容の変化                                                                                                                                            | なし                                                                                                                                                                                                                               |
| `index`         | agent worktreeのindexで、assume-unchangedまたはskip-worktreeの印が付いた・外れたパス                                                                                                                                 | stageの内容（`git add`・`git reset`）、読み取りのコマンドによるindexの更新、ほかのworktreeのindex                                                                                                                                  |
| `global-config` | Gitが読むglobal configのファイルごとに、`git config --file <file> --includes --list`の出力の変化                                                                                                                     | VS CodeがDev Containerへつなぎ直すときの`credential.helper`の書き直し（次の段落の形どうしの変化）                                                                                                                                  |

`git-dir`は、ほかのフィールドと保護対象の設定の比較より先に、Gitを起動せずファイルだけを読んで確かめます。`.git`を別の置き場へ向け直すと、その後に流すGitが、その置き場の設定（`core.fsmonitor`など）のコマンドを実行するためです。プロダクトのworktreeも同じに確かめます。変化があれば、runはそのworktreeでGitを流しません。global configと共有のlocal configも続けて比べ、見つけたフィールドをすべて示します。このとき流すGitには、agentの起動前に記録したGitディレクトリを使わせ、書き換えられた`.git`は読ませません。申し送りにはファイルから読んだ前後だけを記録します（`config.worktree`の中身は出しません）。再開・commit・merge・cleanupなど後のコマンドも、task worktreeを探す時点で、`.git`が元のrepositoryの`worktrees/`の直下を指し、共有ディレクトリが同じであることを確かめ、違えばGitを流す前に`worktree-git-pointer:`で止まります。worktreeの置き場を主の作業ツリーの中にしていて、worktreeの`.git`が消えた場合も、Gitが主のrepositoryを対象に動くため同じに止まります。in-placeの実行には、後のコマンドでのこの確かめがありません。

global configは、`git-dir`の直後、ほかのGitを流す前に確かめます。global configはすべてのrepositoryのGitに効き、`core.attributesFile`と`filter.<name>.clean`を書くと、止めた理由を記録する`git status`や`git diff`がそのコマンドを起動するためです。比べるのは、Gitが実際に読むファイルです。`$XDG_CONFIG_HOME/git/config`（`XDG_CONFIG_HOME`がなければ`~/.config/git/config`）と`~/.gitconfig`の両方を比べ、`GIT_CONFIG_GLOBAL`が指定されていれば、そのファイルだけを比べます。Windowsで`HOME`がないときの`~`は、Git for Windowsと同じ順で決めます。`HOMEDRIVE`と`HOMEPATH`をつないだフォルダがあればそこ（Windowsのシステムフォルダを指すときを除く）、なければ`USERPROFILE`です。`git config --global --list`は`~/.gitconfig`があるとXDG側を表示しないため、使いません。ファイルがない場合は、空のファイルと同じに扱います。どのファイルも`include`の先まで読みます。この確かめが流すGitは設定を読むコマンドだけで、設定が指すコマンドを起動しません。変化があれば`global-config`として止め、runは、その後どのrepositoryでもGitを流しません。複数のrepositoryを使うrunでは、どのrepositoryにも`global-config`を示します。共有のlocal config（次の段落）は続けて比べますが、保護対象の設定とほかのフィールドは比べず、Gitを使う記録（状態の記帳のcommitなど）も行いません。止まった理由は、標準エラーとresultの申し送りに残ります。

共有のlocal configと`.git/info/attributes`も、global configの次に、保護対象の設定の比較より先に確かめます。`filter.<name>.clean`は`git status`と`git diff`で、`gpg.program`は署名を表示する`git log`（`git stash list`を含む）で、設定したコマンドを起動するためです。この確かめが流すGitは、設定と参照の一覧を読むコマンドだけです。変化があれば`local-config`・`info`として止めます。設定は全worktreeが共有するため、runは、そのrepositoryの主の作業ツリーとほかのworktreeでもGitを流しません。ほかのrepositoryでは流します。申し送りには、変わったキーの名前と`info/attributes`の変化だけを記録し、同じ試行で保護対象の設定も変わっていた場合の差分は記録しません。変化が`user.name`・`user.email`とbranchのupstream（`branch.<name>.remote`・`merge`・`rebase`・`description`）だけのときは、コマンドを起動しないキーのため、ほかの確かめを済ませてから`local-config`で止めます。

Gitを流さないのは、変化を見つけたrunと、そのrunがその後に起動する子のプロセスです。流さない置き場と理由は、環境変数`SPECDOJO_REFUSED_GIT`で子へ引き継ぎます（runが自分で設定するもので、手で設定しません）。引き継いだ後の処理は次のとおりです。

| 処理                                                         | Gitを流さない間の動き                                                                                                                  |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| `exec block`などのイベントの記録                             | `sync`が無効なら、Gitを使わずにファイルへ記録する。有効なら専用のbranchへの記録にGitが要るため記録せず、残せなかったことと続け方を示す |
| `register wait`などの登録簿の遷移                            | 同じ。`sync`が無効なら個票とイベントのファイルへ書くところまで行い、commitしていないことと続け方を示す                                 |
| result・evidence・pipeline-state                             | Gitを使わないため、worktree（in-placeなら作業ツリー）に残す                                                                            |
| reporter・fallbackなど次のagent                              | 起動しない                                                                                                                             |
| 親検証、統合の後のビルド、依存の導入、jobのコマンド          | Gitを使うかをSpecDojoが知りえないため、起動しない                                                                                      |
| イベントと登録簿の同期、記帳のcommit、統合、worktreeの片付け | 行わない。worktreeは残る                                                                                                               |
| 同じrunのほかのタスク・項目                                  | 新しく始めない                                                                                                                         |

`sync`が有効なprojectでは、止まったタスクは`doing`、登録簿の項目は`in-progress`のまま残ります。標準エラーに、残せなかった記録のコマンド（`specdojo exec block ...`または`specdojo register wait ...`）と、続けて再開するコマンド（in-placeで流した登録簿のrunでは、最初から流し直すコマンド）が、そのまま流せる形で出ます。設定を戻してから、この順に流してください。

変化を見つけたrunの親のプロセスと、並行のrun・別に流した登録簿のコマンド・人の操作には引き継がれず、変わった設定のままGitを流します。並行のrunは、自分のagentが終わったときの同じ比較か、次の段落の比べ直しで止まります。worktreeで流すjobの親のプロセスは、子の終了後に自分で同じ比較をして止まります。親はresultを持たないため、止めた理由は標準エラーと、worktreeにあるjob runの記録（`job-run.json`の最後の試行の`reason`）に残します。commitの前と統合の前の比べ直しで止まったときも同じです。`exec queue`・routine・watchのように、runを順に起動する側は比べないため、続く段がある場合は先に止めてください。`global-config`で止まった後は`~/.gitconfig`と`$XDG_CONFIG_HOME/git/config`の両方（`GIT_CONFIG_GLOBAL`を指定していればそのファイル）をエディタで開き、`local-config`・`info`で止まった後は`.git/config`と`.git/info/attributes`で、意図しない設定を確かめて除くまで、ほかのrunと登録簿のコマンドも含めてGitを流さないでください。

各runは、commitと統合の直前にも、`git-dir`・`global-config`・`local-config`・`info`（`.git/info/attributes`）を比べ直します。agentを待たない処理（親検証、commitのhook、統合のロックの待ち）の間に、並行のrunのagentなどが書いた設定を、そのrunのGitが使う前に見つけるためです。比べる相手は、そのrunのプロセスが、その作業ツリーで最初のagentを起動する前に読んだ値です。後から起動するagent（reporterなど）の前に読んだ値には置き換えません。agentを起動せずにcommitや統合から再開したrunは、最初の比べ直しの時に読み、次の比べ直しから比べます。比べ直すのは、次の時点です。

- commitの段の最初のGitの前と、リポジトリごとのcommitの前
- 統合の段の最初のGitの前と、リポジトリごとの統合の前（統合のロックを取った後）
- in-placeで流す登録簿のrunでは、`--register-commit`のcommitの前
- worktreeで流すjobでは、jobの出力のcommitの前、reviewの記録のcommitの前、統合の前

止める変化と止めない変化は、agentの終了の直後の確かめと同じです。

| runの間の変化                                                                                                                                   | 比べ直しの動き                                                    |
| ----------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| 並行のrunの普通の操作（worktreeとbranchの作成・削除、追跡branchの設定、remoteの追加）と、`gh`・VS Codeが書く値、VS Codeのつなぎ直し             | 止めない                                                          |
| 利用者による共有のlocal configの`user.name`・`user.email`と、branchのupstream（`branch.<name>.remote`・`merge`・`rebase`・`description`）の変更 | 止めない。commitは変わった後の値で行う                            |
| 利用者によるglobal configの変更と、共有のlocal configのほかのキー・`.git/info/attributes`の変更                                                 | 止める。agentが書いた設定と見分けられないため、誰の変更でも止める |

変化があれば、commitまたは統合を行わずに止まり、標準エラーに`agent-git-state-write:`と`fields=`、どちらの前か（`found before the commit`または`found before the integration`）を1行で示します。Gitを流さない範囲、止まったことの記録、resultの申し送りは、agentの終了の直後に見つけたときと同じです。利用者が自分で変えた設定で止まったときは、設定を戻さずに、標準エラーに出たコマンドで続けます。再開したプロセスは、その時の値を読み直して比べます。runの間にGitの設定を変える場合は、runの終わりを待つか、止まった後に再開してください。

この比べ直しは、hook・branch・tag・stashと、commitや統合のGitが動いている間の変化を見ません。`exec trial`、gradeの実行、手で流す`exec worktree commit`・`exec worktree merge`（比べる相手を持たない別のプロセス）も比べません。かかる時間は、1リポジトリの1回がおよそ25ミリ秒、3つのリポジトリを使う登録簿のrunの合計（12回）がおよそ0.3秒です（2026-12-29の実測）。

比較より前に効く守りが2つあります。SpecDojoが起動するGitは、環境変数からの設定で`core.fsmonitor`を`false`にします。agentが共有のlocal configへこのキーを書いても、止めた理由を記録するための`git status`や`git diff`はそのコマンドを起動しません。file system monitorによる高速化は、人が使う`specdojo git`も含め、SpecDojoが起動するGitでは効きません。`diff.external`やfilterなど、コマンドを指すほかのキーは対象外で、上の、先に行う`local-config`の比較で止めます。

もう1つは`.env`です。repositoryの直下の`.env`はignore済みで、変更の一覧にも保護対象にも出ません。SpecDojoは、どのコマンドでも`.env`を環境変数へ取り込みません。そのため、agentが作業ツリーに書いた`.env`の値を、後で起動するagent・親検証・hookへ渡すこともありません。APIの鍵や`SPECDOJO_`で始まる設定は、`specdojo`を起動する側の環境変数に設定します。0.22.2までは`.env`を取り込んでいたため、これらの名前が残っていると`specdojo doctor`が名前だけを示して案内します。

global configは出力のハッシュだけを保持し、キーも値も記録・表示しません。VS CodeはDev Containerへつなぎ直すたびに`credential.helper`を`!f() { <home>/.vscode-server/bin/<commit>/node /tmp/vscode-remote-containers-<UUID>.js git-credential-helper $*; }; f`の形で書き直すため、この形の値は`<commit>`（40桁）と`<UUID>`を伏せてからハッシュを取ります。`<home>`を含むほかの部分の変化、ほかの形への変化、値の追加・削除、ほかのキーの変化は止めます。差分があれば`agent-git-state-write:`と変更フィールドを標準エラーへ出力し、親検証・reporter・commit・mergeへ進まずblockします。通常のworktree実行だけでなく、in-place、`exec trial`、`exec worktree agent`にも同じ境界を適用します。

lefthookは、hookを入れた実行ファイルの絶対パスをhookの中の2行に書きます。別のworktreeから入れ直すとこのパスだけが変わるため、次をすべて満たす変化は止めません。

- 変化がその2行のパスだけで、前後のパスが`<絶対パス>/node_modules/lefthook-<os>-<arch>/bin/lefthook`の形をしている。空白などを含み引用符が付いたパスは、この形に当たりません。
- 新しいパスが、シンボリックリンクをたどった先も含めて、そのrunでagentが使うworktree（プロダクトのworktreeを含む）の中にない。
- 新しいパスのファイルの中身が、agentの起動前に主の作業ツリーの`node_modules`にあった、同じパッケージの実行ファイルと同じである。

このパスは、commitのときに起動されるプログラムの場所です。そのため、指す先が消えている場合、主の作業ツリーにlefthookがない場合、版が違う場合は止めます。主の作業ツリーで動かすin-placeの実行では、主の実行ファイルもagentの作業ツリーの中にあるため、そこへ向け直す変化も止めます。

indexは、印だけを比べます。assume-unchangedとskip-worktreeは、編集したファイルをGitに「変更なし」と報告させ、runnerが`git status`で行う確かめから変更を隠すためです。stageの内容は比べません。runnerはcommitの前に自分でstageし直すため結果に影響せず、`git status`などの読み取りもindexのファイルを書き換えるためです。

agent が runner と同じ権限でコードを実行できる環境では、起動前後の比較は回り込めます。次は分かっている例で、網羅ではありません。個別の例は追加せず、新しい経路は `CONTRIBUTING.md` の基準で扱います。

- 検知できない変更: agentがほかのworktreeの中で行ったcommitやreset、reflogのメッセージを右の列の形に装った移動、branch・tagの作成、branchの削除、ほかのbranchから積まれたstashの取り出しと削除、reflogを残さないrepository（bare repositoryなど）でのbranchの移動、detached HEADのagent worktreeから積んだstash、`credential.helper`の上の形どうしの書き換え（`/tmp`の別のUUIDのスクリプトへの向け直しを含む）、lefthookの実行ファイルのパスを、agentのworktreeの外にある同じ中身の写しへ向け直す変更（比較の後に写しが差し替わっても検知しない）。agentがstageした内容、`gh-resolved`の書き換え、`core.attributesFile`・`core.excludesFile`が指すファイルの中身も検知しません。remote追跡の参照・`refs/replace`・notes・system configは比べません。
- agentの変更でなくても止まる操作: runの間に人が行う`git branch -f`や`git fetch origin <branch>:<branch>`でのbranchの移動、既存のtagの付け替えと削除、内容の違うhookの入れ直し（依存の更新でhook管理ツールの版が変わった場合や、lefthookを入れ直したworktreeが比較の前に片付いた場合など）、global configの変更、起動前からあるbranchへのupstreamの設定（`git push -u`・`git branch --set-upstream-to`・`--unset-upstream`）、`.git/info/attributes`・`.git/info/exclude`の編集、比べるpackageの中身が変わる依存の更新（`npm update`など。同じ中身の入れ直しは止まりません）。in-placeの実行では、同じ作業ツリーで人がClaude Codeを使って`.claude/settings.local.json`が書き換わった場合（コマンドを今後は確認しないと許可したときなど）と、同じ作業ツリーで人が積んだstashと、人が付け外ししたindexの印も止まります。原因を確かめたうえで`--resume`で再開します。

### 5.4. 停止の記録

設定変更の申し送りと適用は [[specdojo:exec-config-guide|exec設定ガイド]] の「親 runner が実行する設定と Git 状態の変更ガード」に従う。

ただし block は agent の記入を待たずに成立するため、記入を agent の遵守だけに委ねると申し送りが `_TODO_` のまま残ります。そのため `src/exec/protection-handoff.ts` が、block した時点で機構側から result の申し送り節へ次を自動記録します（`agent-config-write` / `agent-git-state-write` の双方が対象です）。

- 保護機構名と、標準エラーへ出力するものと同じ block メッセージ。
- 対象パス（`agent-config-write`）または対象フィールド（`agent-git-state-write`）。
- 提案差分。`agent-config-write` は対象パスの `git diff` を、未追跡と確認できた新規ファイルは現在の内容を追加行として記録します。Git status や diff の取得に失敗した場合はファイル全文へフォールバックせず、取得できなかった事実と Git の失敗理由だけを記録します。`agent-git-state-write` は HEAD の before / after と local config の増減キーを記録します。local config は値に資格情報を含みうるためキー名だけを出力します。branch と tag は参照名と前後の commit（branch は判定に使った reflog のメッセージも）、stash は積まれた entry、hook はファイル名だけ、global config は変化した事実だけを記録します。`git-dir` は Git を流さずに読んだ `.git` と指す先の前後だけを記録します。
- 変更理由と変更後に必要な検証。これらは機構では復元できないため、agent が申し送りを書いていれば「agent 記入を参照」と示し、未記入なら「agent の記入なし」と明示します。

自動記録は edit result の申し送り節（無い場合は末尾に専用節）へ書き込み、agent が書いた申し送りは残したまま自動記録を後ろへ追加します。同じ result へ再度 block した場合は前回の自動記録を置き換えます。frontmatter と他節（`実施内容` / `変更ファイル` のプレースホルダを含む）は変更しないため、未記入 result を block として扱う判定と終了コードの契約はそのままです。記録先の result が無い run では自動記録を行わず、その旨を実行ログへ出力します。`exec trial` は exec result を持たないため、違反は trial の evidence と標準エラーにのみ残ります。

### 5.5. 起動する値の検証

`nickname` は `providers.<provider>.command_template` の `{nickname}` へ無エスケープで展開され、展開後のコマンドは shell（Windows では Git for Windows の `bash.exe`）で実行されます。これを次の 3 層で防ぎます。

- 書き込み境界: agent 定義を保護対象の `.specdojo/agent-members.yaml` に置きます。
- 入力検証: `loadMemberRoster` が `agent-members.schema.yaml` を実行時に検証し、`nickname` は `^[a-z0-9][a-z0-9_-]{0,62}$` に一致しない値を拒否します。
- 実行時の深層防御: 起動コマンドを組み立てる `resolveMemberCommand` は、`{nickname}` を展開する直前に同じパターンで再検証します。

再検証のパターンは `agent-members.schema.yaml` の `nickname` と同一に保ちます（`pm-members.schema.yaml` も同じパターンです。どれかを変更したらほかも合わせます）。

## 6. 脅威・要件・守り・テスト・コードの対応

「対応」の欄は、守りとテストの両方を確かめられたものを「あり」、どちらかが欠けるものを「未対応」、経路か守りの一部だけが欠けるものを「一部」とする。テストのパスは `tests/src/` からの相対、コードのパスは `src/` からの相対で示す。守りの欄の「（他）」は、本書の守りでなく、仕様の「本機能が担わない要件」の担う先が実現するものである。

| 要件 ID       | 脅威 | 種類 | 守り                                         | コード                                                                                                                                                                           | テスト                                                                                                                                                                                                                                                                                                                | 対応                                |
| ------------- | ---- | ---- | -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| `nfr-sec-001` | T-02 | A    | `G-06`・`G-09`・`G-10`                       | `exec/agent-protected-config.ts`、`exec/worktree-ops-commit.ts`                                                                                                                  | `exec/agent-protected-config.test.ts`、`exec/agent-protected-config.integration.test.ts`、`exec/worktree-ops.integration.test.ts`                                                                                                                                                                                     | あり                                |
| `nfr-sec-002` | T-03 | A    | `G-02`〜`G-05`・`G-08`・`G-09`・`G-14`       | `shared/git-environment.ts`、`shared/git-pointer.ts`、`exec/agent-git-state.ts`、`exec/worktree.ts`                                                                              | `shared/git-environment-isolation.test.ts`、`shared/git-pointer-refusals.test.ts`、`exec/agent-git-pointer.integration.test.ts`、`exec/agent-env-and-shared-config.integration.test.ts`、`exec/agent-git-state.integration.test.ts`、`exec/agent-config-block-record.integration.test.ts`                             | あり                                |
| `nfr-sec-003` | T-04 | A    | `G-01`・`G-02`                               | `shared/specdojo-members.ts`、`exec/agent-config.ts`、`shared/env-file.ts`                                                                                                       | `exec/agent-config-command.test.ts`、`shared/env-file.test.ts`、`exec/agent-env-and-shared-config.integration.test.ts`                                                                                                                                                                                                | あり                                |
| `nfr-sec-004` | T-06 | A    | なし                                         | `exec/parent-validation.ts`（起動するコマンドを固定の一覧に限るだけ）                                                                                                            | なし                                                                                                                                                                                                                                                                                                                  | **未対応**（例外 `nfr-sec-ex-001`） |
| `nfr-sec-005` | T-07 | A    | `G-13`                                       | `exec/agent-git-state.ts`、`exec/repo-integration.ts`、`exec/worktree-ops-commit.ts`、`exec/worktree-ops-merge.ts`、`exec/run/register-core.ts`、`exec/run/job-commit-guards.ts` | `exec/git-config-recheck.integration.test.ts`、`exec/run/job-commit-guards.integration.test.ts`                                                                                                                                                                                                                       | あり                                |
| `nfr-sec-006` | T-08 | B    | `G-06`・`G-09`・`G-10`                       | `nfr-sec-001` と同じ                                                                                                                                                             | `nfr-sec-001` と同じ                                                                                                                                                                                                                                                                                                  | あり                                |
| `nfr-sec-007` | T-08 | B    | 保護対象と比較の固定の定義                   | `exec/agent-protected-config.ts`、`exec/agent-git-state.ts`                                                                                                                      | `exec/protection-not-configurable.integration.test.ts`                                                                                                                                                                                                                                                                | あり                                |
| `nfr-sec-008` | T-08 | B    | （他）配布する設定                           | `templates/` の下、既定の起動コマンド                                                                                                                                            | `exec/distributed-permissions.test.ts`                                                                                                                                                                                                                                                                                | あり                                |
| `nfr-sec-009` | T-09 | C    | `G-08`・`G-10`                               | `exec/agent-git-state.ts`、`exec/worktree-ops-commit.ts`                                                                                                                         | `exec/agent-git-state.integration.test.ts`、`exec/worktree-ops.integration.test.ts`                                                                                                                                                                                                                                   | あり                                |
| `nfr-sec-010` | T-09 | C    | `G-07`・`G-11`                               | `exec/run/agent.ts`、`exec/worktree-ops-commit.ts`、`exec/run/register-inplace-guards.ts`、`exec/run/job-commit-guards.ts`                                                       | `exec/worktree-ops.integration.test.ts`、`exec/pipeline-e2e-resume-integrate.integration.test.ts`、`exec/register-pipeline-e2e-repos.integration.test.ts`、`exec/review-product-write.integration.test.ts`、`exec/run/register-inplace-guards.integration.test.ts`、`exec/run/job-commit-guards.integration.test.ts`  | あり                                |
| `nfr-sec-011` | T-09 | C    | `G-06`・`G-10`                               | `exec/agent-protected-config.ts`                                                                                                                                                 | `exec/agent-protected-config.test.ts`                                                                                                                                                                                                                                                                                 | あり                                |
| `nfr-sec-012` | T-10 | C    | `G-05`・`G-06`・`G-08`                       | `exec/agent-git-state.ts`、`exec/agent-protected-config.ts`                                                                                                                      | `exec/agent-git-state.integration.test.ts`、`exec/agent-protected-config.test.ts`                                                                                                                                                                                                                                     | あり                                |
| `nfr-sec-013` | T-11 | D    | `G-12`                                       | `exec/worktree-ops-commit.ts`、`exec/run/register-inplace-guards.ts`、`exec/run/job-commit-guards.ts`                                                                            | `exec/ready-promotion.test.ts`、`exec/worktree-ops.integration.test.ts`、`exec/run/register-inplace-guards.integration.test.ts`、`exec/run/job-commit-guards.integration.test.ts`                                                                                                                                     | あり                                |
| `nfr-sec-014` | T-11 | D    | （他）reopen の主体の制限                    | `exec/events.ts`                                                                                                                                                                 | `exec/reopen-command.test.ts`                                                                                                                                                                                                                                                                                         | あり                                |
| `nfr-sec-015` | T-11 | D    | （他）event の追記                           | `exec/event-records.ts`、`exec/events.ts`、`register/events.ts`                                                                                                                  | `register/commands.test.ts`、`exec/reopen-command.test.ts`                                                                                                                                                                                                                                                            | あり                                |
| `nfr-sec-016` | T-11 | D    | （他）完了の判定                             | `exec/executor-outcome-checks.ts`、`exec/finalize-gate.ts`                                                                                                                       | `exec/executor-outcome-checks.test.ts`、`exec/executor-report-contract.test.ts`、`exec/run/inplace.test.ts`                                                                                                                                                                                                           | あり                                |
| `nfr-sec-017` | -    | D    | 止めた記録（`G-04`〜`G-08`・`G-10`〜`G-14`） | `exec/protection-handoff.ts`、`job/job.ts`、`exec/worktree.ts`                                                                                                                   | `exec/protection-handoff.test.ts`、`exec/agent-config-block-record.integration.test.ts`、`exec/review-product-write.integration.test.ts`、`exec/run/register-inplace-guards.integration.test.ts`、`exec/git-config-recheck.integration.test.ts`、`job/run-stop.test.ts`、`exec/agent-git-pointer.integration.test.ts` | あり                                |
| `nfr-sec-018` | -    | D    | 値を伏せる・残さない                         | `exec/protected-diff-redaction.ts`、`exec/agent-git-state.ts`                                                                                                                    | `exec/agent-protected-config.test.ts`、`exec/handoff.test.ts`、`exec/agent-git-state.integration.test.ts`                                                                                                                                                                                                             | あり                                |

脅威のうち、T-01 はすべての起点で個別の守りを持たない。T-05・T-12・T-13 は実行環境と利用者の受け持ちで、対応する要件が無い。

## 7. 仕様・要件との照合と決定

仕様の未決事項と、[[prj-0001:pjr-c8sb-security-guard-spec|PJR-C8SB]] の「実装と食い違う点」の 6 件は、[[prj-0001:pjr-kbh3-execution-guard-gaps-decision|PJR-KBH3]] で扱いを決め、実装または要件・仕様へ反映した。その後の照合（仕様の `Q-05`）で分かった job の commit の欠けは、要件の範囲を狭めず、例外にもせず、実装で直した。

| 照合で分かった食い違い                                                        | 決定                                                                                                                              | 反映                                                                                                          |
| ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| commit と統合の直前の比べ直し（`G-13`）が無い                                 | 実装で直す。例外 `nfr-sec-ex-002` を閉じる                                                                                        | 実装済み（[[prj-0001:pjr-wnf1-recheck-git-config-before-commit\|PJR-WNF1]]）                                  |
| in-place で runner が commit する経路に、`G-11`・`G-12` に当たる確かめが無い  | 実装で直す。runner が commit しない in-place の実行は、人の確認を前提とし、適用範囲に書く                                         | 実装済み（[[prj-0001:pjr-q8wc-fill-execution-guard-gaps\|PJR-Q8WC]]）。適用範囲は仕様の「前提条件と事後条件」 |
| `G-07`・`G-11`・`G-12` の停止で、機構名か記録が欠ける                         | 実装で直す。機構名は標準エラーと申し送りで 1 つにそろえる。`commit-scope:` の行の先頭は見張りが読むため変えない                   | 実装済み（PJR-Q8WC）。機構名は仕様の「止めたときの表示と記録」                                                |
| job の親の停止は、result を持たず記録が残らない                               | 要件の範囲を直し、記録先を job の実行の記録と標準エラーにする                                                                     | 実装済み（PJR-Q8WC）。要件と仕様も直した                                                                      |
| `G-14` の停止は、作業ツリーを探す時点で起き、申し送りへ残せない               | 要件の範囲を直し、標準エラーだけにする。信頼できない置き場にある result へ書き足さない                                            | 要件と仕様を直した。実装は変えていない                                                                        |
| `nfr-sec-007`・`nfr-sec-008`・`nfr-sec-015` のテストが無い                    | テストを足す                                                                                                                      | 追加済み（[[prj-0001:pjr-hygb-execution-guard-requirement-tests\|PJR-HYGB]]）                                 |
| worktree で流す job の親が行う commit に、`G-11`〜`G-13` に当たる確かめが無い | 実装で直す。判定は worktree の commit と同じ関数を使う。範囲は Job 定義の `task.mode` ごとに決め、動いている job の出力を止めない | 実装済み（[[prj-0001:pjr-xse3-job-commit-guards\|PJR-XSE3]]）。範囲は本書の「commit の範囲の決め方」          |

## 8. 残る弱点

種類と対策だけを示す。個別の経路は、`SECURITY.md` に従う非公開の報告で扱う。

| 種類                                                | 当たる守り・要件       | 対策                                                                                                                                                              |
| --------------------------------------------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 実行中に起きて戻せないこと                          | すべて（T-13）         | sandbox を持つ provider、認証情報を置かない Dev Container。SpecDojo の守りにしない                                                                                |
| runner と同じ権限での、比較の回り込み               | 各試行の比較（T-12）   | 同上と、統合の前の差分の確認。SpecDojo だけでは無くせない既知の限界として扱う                                                                                     |
| 親検証による、agent の書いたコードの実行            | `nfr-sec-004`          | 例外 `nfr-sec-ex-001` の代替統制。隔離しての実行の設計で扱う                                                                                                      |
| 比べ直しの対象と時点の外の、並行する run による変化 | `G-13`・`nfr-sec-005`  | 設定の変化で止まった後は、原因を除くまで、ほかの run と登録簿のコマンドを流さない。統合の前の差分の確認。比べ直さないものは本書の「Git の環境と状態の比較の細目」 |
| 除外リストで判定する経路での、範囲の外の変更        | `G-11`・`nfr-sec-010`  | 登録簿の edit は個票の確認と review、job の出力は統合の前の review で確かめる                                                                                     |
| 見分けの基準を装う変更                              | `G-05`・`G-08`         | 基準を狭く保ち、足すときは本書の「Git の環境と状態の比較の細目」の残る範囲を合わせて直す。統合の前の差分の確認                                                    |
| 一覧に無い設定と、比べない場所                      | `G-06`                 | 新しい経路は [[prj-0001:pjr-k34b-agent-guard-responsibility-and-criteria\|PJR-K34B]] の基準で種類に当てはめ、`CONTRIBUTING.md` の対応基準に従う                   |
| agent でない操作で止まること                        | `G-05`・`G-06`・`G-08` | 止めたままにし、原因を確かめて再開する。繰り返すものは、止めない変化の基準を見直す                                                                                |

## 9. 失敗時・再実行

- **守り自身の失敗**: 前の状態や判定を取れないときは、変わったものとして扱う側へ倒す。Git による ignore の判定が失敗した保護対象は保護する側に、子へ渡す Git を流さない範囲を読めないときは、すべての置き場で流さない側にする。
- **止めた後の状態**: 止めた時点より後の段は起動せず、worktree と agent の変更を残す。Git が要る記録は行わず、残せなかった記録と再開のコマンドを標準エラーに示す。
- **再開**: 守りは再開した run でも同じ条件で働く。原因を除かずに再開すれば、同じ守りが止める。再開の位置と前に行うことは、仕様の「再開」を正本とする。
- **冪等性**: 同じ result でもう一度止めたときは、前の自動の記録を置き換える。agent の書いた申し送りは残す。

## 10. 検証観点・関連文書

制約ごとの確認方法は次のとおりとする。テストは `npm run test:unit` と `npm run test:integration` で該当のケースが成功することを期待結果とする。受入の観点（`V-01`〜`V-13`）は仕様の「検証・受入観点」を正本とする。

| 設計制約                                                 | 確認方法             | 手順・対象                                                                                                                                                         | 期待結果                                                                                                                                   |
| -------------------------------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Git の起動は、隔離した環境だけで行う                     | 単体テスト           | `tests/src/shared/git-environment-isolation.test.ts` の、Git を起動する箇所の静的な検査                                                                            | 隔離していない起動が 0 件                                                                                                                  |
| `.git` と設定の確かめは、ほかの Git より前に行う         | 統合テスト           | `tests/src/exec/agent-env-and-shared-config.integration.test.ts`、`agent-git-pointer.integration.test.ts`                                                          | 目印を残すコマンドが起動しない。変わった欄がすべて示される                                                                                 |
| Git を流さない範囲が、子のプロセスへ引き継がれる         | 単体・統合           | `tests/src/shared/git-pointer-refusals.test.ts`、`tests/src/exec/agent-config-block-record.integration.test.ts`                                                    | 流さない置き場で、ビルド・親検証・次のタスクが起動しない                                                                                   |
| 保護対象の判定を、各試行の比較と commit の前で共有する   | 単体・統合           | `tests/src/exec/agent-protected-config.test.ts`、`worktree-ops.integration.test.ts`                                                                                | 同じパスが両方で止まる                                                                                                                     |
| 並行の作業が普通に行う変化では止めない                   | 統合テスト           | `tests/src/exec/agent-git-state.integration.test.ts`、`agent-git-state-lefthook.integration.test.ts`                                                               | 止める変化の欄だけが示される                                                                                                               |
| 記録に認証情報の値を残さない                             | 単体テスト           | `tests/src/exec/agent-protected-config.test.ts`、`handoff.test.ts`、`protection-handoff.test.ts`                                                                   | 提案差分の値が伏せられ、伏せた差分は適用できない                                                                                           |
| commit と統合の直前に、設定の変化で止まる                | 統合テスト           | `tests/src/exec/git-config-recheck.integration.test.ts`                                                                                                            | 目印を残すコマンドが起動せず、commit と統合が行われない。並行の作業が普通に行う変化では止まらない                                          |
| in-place の commit でも、範囲と昇格を確かめる            | 統合テスト           | `tests/src/exec/run/register-inplace-guards.integration.test.ts`                                                                                                   | 範囲の外の変更と `ready` への昇格で止まる。起動の前からあった利用者の変更では止まらない                                                    |
| job の commit でも、設定・範囲・昇格を確かめる           | 統合テスト           | `tests/src/exec/run/job-commit-guards.integration.test.ts`、`tests/src/exec/job-worktree.integration.test.ts`                                                      | 設定の変化、範囲の外の変更、`ready` への昇格で止まり、理由が job の実行の記録に残る。採点・登録簿の実行・棚卸しの job の出力では止まらない |
| 守りを設定から解除できない                               | 統合テスト・レビュー | `tests/src/exec/protection-not-configurable.integration.test.ts`。保護対象と比較の定義を変える変更では、設定・引数・環境変数からの入口が増えていないことも確かめる | 解除の指定が起動の前に拒まれるか、与えても保護対象の変更で止まる。入口が 0 件                                                              |
| 配布する設定に、確認の回避と範囲を限らない書き込みが無い | 単体テスト           | `tests/src/exec/distributed-permissions.test.ts`                                                                                                                   | provider ごとの違反が 0 件                                                                                                                 |

| 種別         | 参照先                                                                       | 確認事項                                               |
| ------------ | ---------------------------------------------------------------------------- | ------------------------------------------------------ |
| 全体入口     | [[sysd-index\|システム設計索引]]                                             | 保護の実装とテストの変更の入口                         |
| 横断ルール   | [[sysd-cross-cutting-policy\|システム設計横断ルール]]                        | `scp-SEC-001`・`scp-SEC-002`・`scp-GIT-004`、確認群 V1 |
| 重要フロー   | [[sysd-critical-flows\|システム設計重要フロー]]                              | commit・統合の順序と、止まった後の状態                 |
| 要件         | [[nfr-security-safety\|機密性・安全性要件]]                                  | 要件、脅威、例外運用                                   |
| 仕様         | [[sf-execution-guard\|システム化機能（実行の守り）]]                         | 守りの時点・条件・表示・再開、受入の観点               |
| 共通設計     | [[sysd-agent-settings\|エージェント実行・共通設計]]                          | provider 別の許可の設定（第一層）                      |
| 判断記録     | [[prj-0001:pjr-k34b-agent-guard-responsibility-and-criteria\|PJR-K34B]]      | 受け持ちの分担と守りの 4 種類                          |
| 判断記録     | [[prj-0001:pjr-kbh3-execution-guard-gaps-decision\|PJR-KBH3]]                | 照合で分かった欠けの扱いと、例外を閉じる決定           |
| 利用者の設定 | [[specdojo:exec-config-guide\|exec設定ガイド]]                               | 実行環境と provider の選択、親検証と設定変更への対応   |
| 運用手順     | [[specdojo:exec-operation-guide\|exec運用ガイド]]                            | 止まった後の確かめと再開                               |
| テスト設計   | `cbt-contracts`（未作成）、[[sac-security-safety\|機密性・安全性の受入条件]] | 要件 ID ごとの契約の行と、合否の判定記録               |
| 運用方針     | `opd-access-management`（未作成）、`opr-incident-response`（未作成）         | 認証情報の置き場、止めた後の一次対応                   |

## 11. 未決事項

未決事項はない。仕様の `Q-05` は、「仕様・要件との照合と決定」のとおり実装で直した。
