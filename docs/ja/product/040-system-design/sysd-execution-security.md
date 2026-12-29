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
- 保護対象の一覧、止める変化と止めない変化の細目: [[specdojo:exec-config-guide|exec設定ガイド]] の「agent 権限とプロンプトインジェクション対策」と、実装の固定の定義。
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

止まる条件は仕様の「守りの一覧」を正本とし、ここでは採った理由・止めない変化・残る範囲だけを示す。「残る範囲」は種類までにとどめ、細目は exec設定ガイドの同じ章に委ねる。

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

| 照合で分かった食い違い                                                        | 決定                                                                                                                              | 反映                                                                                                              |
| ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| commit と統合の直前の比べ直し（`G-13`）が無い                                 | 実装で直す。例外 `nfr-sec-ex-002` を閉じる                                                                                        | 実装済み（[[prj-0001:pjr-wnf1-recheck-git-config-before-commit\|PJR-WNF1]]）                                      |
| in-place で runner が commit する経路に、`G-11`・`G-12` に当たる確かめが無い  | 実装で直す。runner が commit しない in-place の実行は、人の確認を前提とし、適用範囲に書く                                         | 実装済み（[[prj-0001:pjr-q8wc-fill-execution-guard-gaps\|PJR-Q8WC]]）。適用範囲は仕様の「前提条件と事後条件」     |
| `G-07`・`G-11`・`G-12` の停止で、機構名か記録が欠ける                         | 実装で直す。機構名は標準エラーと申し送りで 1 つにそろえる。`commit-scope:` の行の先頭は見張りが読むため変えない                   | 実装済み（PJR-Q8WC）。機構名は仕様の「止めたときの表示と記録」                                                    |
| job の親の停止は、result を持たず記録が残らない                               | 要件の範囲を直し、記録先を job の実行の記録と標準エラーにする                                                                     | 実装済み（PJR-Q8WC）。要件と仕様も直した                                                                          |
| `G-14` の停止は、作業ツリーを探す時点で起き、申し送りへ残せない               | 要件の範囲を直し、標準エラーだけにする。信頼できない置き場にある result へ書き足さない                                            | 要件と仕様を直した。実装は変えていない                                                                            |
| `nfr-sec-007`・`nfr-sec-008`・`nfr-sec-015` のテストが無い                    | テストを足す                                                                                                                      | 追加済み（[[prj-0001:pjr-hygb-execution-guard-requirement-tests\|PJR-HYGB]]）                                     |
| worktree で流す job の親が行う commit に、`G-11`〜`G-13` に当たる確かめが無い | 実装で直す。判定は worktree の commit と同じ関数を使う。範囲は Job 定義の `task.mode` ごとに決め、動いている job の出力を止めない | 実装済み（[[prj-0001:pjr-xse3-job-commit-guards\|PJR-XSE3]]）。範囲は exec設定ガイドの「commit 対象の許可リスト」 |

## 8. 残る弱点

種類と対策だけを示す。個別の経路は、`SECURITY.md` に従う非公開の報告で扱う。

| 種類                                                | 当たる守り・要件       | 対策                                                                                                                                             |
| --------------------------------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| 実行中に起きて戻せないこと                          | すべて（T-13）         | sandbox を持つ provider、認証情報を置かない Dev Container。SpecDojo の守りにしない                                                               |
| runner と同じ権限での、比較の回り込み               | 各試行の比較（T-12）   | 同上と、統合の前の差分の確認。SpecDojo だけでは無くせない既知の限界として扱う                                                                    |
| 親検証による、agent の書いたコードの実行            | `nfr-sec-004`          | 例外 `nfr-sec-ex-001` の代替統制。隔離しての実行の設計で扱う                                                                                     |
| 比べ直しの対象と時点の外の、並行する run による変化 | `G-13`・`nfr-sec-005`  | 設定の変化で止まった後は、原因を除くまで、ほかの run と登録簿のコマンドを流さない。統合の前の差分の確認。比べ直さないものの正本は exec設定ガイド |
| 除外リストで判定する経路での、範囲の外の変更        | `G-11`・`nfr-sec-010`  | 登録簿の edit は個票の確認と review、job の出力は統合の前の review で確かめる                                                                    |
| 見分けの基準を装う変更                              | `G-05`・`G-08`         | 基準を狭く保ち、足すときは exec設定ガイドの「残る範囲」を合わせて直す。統合の前の差分の確認                                                      |
| 一覧に無い設定と、比べない場所                      | `G-06`                 | 新しい経路は [[prj-0001:pjr-k34b-agent-guard-responsibility-and-criteria\|PJR-K34B]] の基準で種類に当てはめ、当たるものだけ一覧へ足す            |
| agent でない操作で止まること                        | `G-05`・`G-06`・`G-08` | 止めたままにし、原因を確かめて再開する。繰り返すものは、止めない変化の基準を見直す                                                               |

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

| 種別         | 参照先                                                                  | 確認事項                                                 |
| ------------ | ----------------------------------------------------------------------- | -------------------------------------------------------- |
| 全体入口     | [[sysd-index\|システム設計索引]]                                        | 保護の実装とテストの変更の入口                           |
| 横断ルール   | [[sysd-cross-cutting-policy\|システム設計横断ルール]]                   | `scp-SEC-001`・`scp-SEC-002`・`scp-GIT-004`、確認群 V1   |
| 重要フロー   | [[sysd-critical-flows\|システム設計重要フロー]]                         | commit・統合の順序と、止まった後の状態                   |
| 要件         | [[nfr-security-safety\|機密性・安全性要件]]                             | 要件、脅威、例外運用                                     |
| 仕様         | [[sf-execution-guard\|システム化機能（実行の守り）]]                    | 守りの時点・条件・表示・再開、受入の観点                 |
| 共通設計     | [[sysd-agent-settings\|エージェント実行・共通設計]]                     | provider 別の許可の設定（第一層）                        |
| 判断記録     | [[prj-0001:pjr-k34b-agent-guard-responsibility-and-criteria\|PJR-K34B]] | 受け持ちの分担と守りの 4 種類                            |
| 判断記録     | [[prj-0001:pjr-kbh3-execution-guard-gaps-decision\|PJR-KBH3]]           | 照合で分かった欠けの扱いと、例外を閉じる決定             |
| 利用者の設定 | [[specdojo:exec-config-guide\|exec設定ガイド]]                          | 保護対象の一覧、止める変化と止めない変化、残る範囲の細目 |
| 運用手順     | [[specdojo:exec-operation-guide\|exec運用ガイド]]                       | 止まった後の確かめと再開                                 |
| テスト設計   | `cbt-contracts`（未作成）、`sac-security-safety`（未作成）              | 要件 ID ごとの契約の行と、合否の判定記録                 |
| 運用方針     | `opd-access-management`（未作成）、`opr-incident-response`（未作成）    | 認証情報の置き場、止めた後の一次対応                     |

## 11. 未決事項

未決事項はない。仕様の `Q-05` は、「仕様・要件との照合と決定」のとおり実装で直した。
