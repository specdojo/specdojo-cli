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

対象は、[[sf-execution-guard|システム化機能（実行の守り）]] が定める守りの実現方法である。守りの時点・対象・止まる条件・表示・再開は同書（以下「仕様」）を正本とし、本書は「なぜその形にしたか」「どのコードとテストが担うか」「何が残るか」を扱う。利用者は、守りの実装とテストを変える開発者、受入条件と契約のテストを設計する QE、例外の承認を判断する PO である。

| 区分   | 範囲                                                                                                                                                                                                                                   |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 対象   | runner と SpecDojo のコマンドが行う、起動の値の検証、環境の隔離、各試行の前後の比較、commit の前の再検査、Git を流さない状態、止めた記録                                                                                               |
| 対象外 | agent のプロセスを閉じ込めること（実行環境の受け持ち）、provider 別の許可の設定（[[sysd-agent-settings\|エージェント実行・共通設計]] と子設計）、親検証に入れる検査の選択（利用者）、対話型オーケストレーターの push（`guarded-push`） |

委譲先は次のとおりとする。

- 必須・禁止の規則: [[sysd-cross-cutting-policy|システム設計横断ルール]] の `scp-SEC-001`・`scp-SEC-002`・`scp-GIT-004`。本書へ写さない。
- 利用者が選ぶ設定: [[specdojo:exec-config-guide|exec設定ガイド]]。
- 止まった後の手順: [[specdojo:exec-operation-guide|exec運用ガイド]]。

照合した実装は、0.23.0 に入った `cli` の commit `b08848b6`（2026-12-29）である。「検証観点・関連文書」に挙げるケース名は、0.23.3（`feae0de8`）のテストで確かめた。合否は親検証と受入条件で判定し、本書の対応表は実施済み・合格済みを表さない。

## 2. 設計方針・採用理由

受け持ちの分担と守りの 4 種類（A〜D）は、[[nfr-security-safety|機密性・安全性要件]] の「受け持ちの分担」に従う。その上で、次の方針を採る。

| 方針                                             | 採った理由                                                                                                           | 採らなかった形と境界                                                                                                                           |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| agent の終了の後に、前後を比べて止める           | provider ごとに許可の粒度が違い、書き込みの時点で止める共通の手段が無い。比較は provider に依らず同じ条件で働く      | 書き込みの時点での拒否は provider の許可の設定に任せる。実行中に起きて戻せないことは、この形では防げない                                       |
| 比較の入力に、provider の許可の設定を使わない    | 許可の設定は agent が書ける場所にもある。判定に使うと、設定の書き換えで守りが変わる                                  | provider の設定は、agent が早く知るための第一層として残す                                                                                      |
| 保護対象と比較の定義を、コードの固定の定義に置く | 設定ファイル・引数・環境変数から変えられると、agent や取り込んだ文書の指示で解除できる（`nfr-sec-007`）              | リポジトリごとの追加・除外の設定は置かない。必要な変更は申し送りと、agent の実行の外での適用で扱う                                             |
| Git を流す前に、ファイルだけを読んで確かめる     | Git は設定に書かれたコマンドを起動する。agent が変えた設定のまま Git で比べると、比べる操作がそのコマンドを動かす    | Git を使う比較は、置き場と設定が変わっていないと分かった後に行う                                                                               |
| 見つけた後は、その run では Git を流さない       | 止めた理由の記録や後片付けにも Git を使うため、止めただけでは `nfr-sec-002` を満たせない                             | 親のプロセス、並行する run、人の操作には及ぼさない。プロセスをまたぐ排他は持たず、各 run の比較に任せる                                        |
| 並行の作業が普通に行う変化は止めない             | branch・tag・stash・hook・共有の設定は全 worktree が共有する。前後の差だけで止めると止まり続け、守りを外す動機になる | 見分けは前後の状態と Git の記録に依るため、「残る弱点」の限界が残る                                                                            |
| 止めた記録は runner が書く                       | 止まるのは agent の記入を待たない時点で、agent の遵守に任せると記録が空のまま残る                                    | 変更の理由と、変更の後に要る検証は機構では復元できない。agent の記入の有無だけを示す                                                           |
| commit の前に、もう一度確かめる                  | 段をまたいで残った変更、agent 自身の commit、commit の範囲は、各試行の比較では確かめられない                         | in-place と job の commit も、worktree の commit と同じ関数で判定する。runner が commit しない in-place の実行は、人が差分を確かめる前提とする |
| commit と統合の直前に、Git の設定を比べ直す      | agent を待たない処理（親検証、hook、統合のロックの待ち）の間に、並行する run が共有の設定を変えることがある          | 「最後に取った状態」とは比べない。後から起動する reporter の前の読み取りが、親検証の間の変化を取り込み、気づけなくなるため                     |

## 3. 責務分担・境界

| 構成要素                       | 責務                                                                                                                                                 | 責務外                                                                  | 参照する SSOT                                                                              |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| runner（agent の起動の各経路） | 各試行の前に状態を取り、終了の直後に決まった順で比べ、止めたら後の段を起動しない                                                                     | 段の状態・退避・再開の仕組み（[[sf-task-execution\|タスク実行]]）       | `src/exec/run/agent.ts`、`src/exec/run/in-place.ts`、`src/exec/trial-core.ts`              |
| 保護対象の設定の比較           | 保護対象のパスの判定、前後の内容の比較、既知の生成物の除外                                                                                           | 保護対象の一覧を設定で変えること                                        | `src/exec/agent-protected-config.ts`、`scp-SEC-002`                                        |
| Git の状態の比較               | `.git` の指す先、設定、参照などの比較と、止めない変化の見分け。commit と統合の直前の、設定の比べ直し                                                 | remote 追跡の参照、system の設定                                        | `src/exec/agent-git-state.ts`、`src/shared/git-pointer.ts`、`scp-GIT-004`                  |
| Git の起動                     | リポジトリ固有の環境変数の除去、監視コマンドの無効化、Git を流さない置き場での不起動                                                                 | shell と npm script が直接起動する Git（呼び出しの境界で隔離する）      | `src/shared/git-environment.ts`、`src/shared/git.ts`                                       |
| worktree の commit             | 保護対象の再検査、commit の範囲、`ready` への昇格の確かめ                                                                                            | 統合の順序と競合の扱い（[[sysd-critical-flows\|重要フロー]]）           | `src/exec/worktree-ops-commit.ts`                                                          |
| in-place の commit             | 登録簿の run で runner が commit する前の、commit の範囲と `ready` への昇格の確かめ                                                                  | runner が commit しない in-place の実行の差分の確認（人）               | `src/exec/run/register-inplace-guards.ts`、`src/exec/run/register-core.ts`                 |
| job の commit                  | worktree で流す job の親が commit する前の、設定の比べ直し、commit の範囲、`ready` への昇格の確かめ。範囲は、起動の前に親が読んだ Job 定義から決める | job の中でコマンドが起動した run の commit（その run の守りが確かめる） | `src/exec/run/job-commit-guards.ts`、`src/exec/run/job.ts`                                 |
| 止めた記録                     | 止めた機構・対象・理由と、提案差分または次の操作の記録。認証情報を含みうる値を伏せる                                                                 | 提案差分の適用（`exec handoff apply`。人の確認の後）                    | `src/exec/protection-handoff.ts`、`src/exec/protected-diff-redaction.ts`、`src/job/job.ts` |
| 親検証                         | 固定の一覧にある ID のコマンドだけを、Git の環境を隔離して起動する                                                                                   | agent の書いたコードを実行しないこと（`nfr-sec-ex-001`）                | `src/exec/parent-validation.ts`                                                            |
| 実行環境と利用者               | agent が読める・書ける・送れる範囲、親検証に入れる検査、提案差分と push の承認                                                                       | -                                                                       | [[nfr-security-safety\|機密性・安全性要件]] の「SpecDojo が守らない範囲」                  |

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

- **順序の理由**: `G-04`・`G-05` と、commit の前の `G-13` を最初に置くのは、後に続く確かめが流す Git に、変わった設定を読ませないためである。`G-06` を `G-08` より前に置くのは、提案差分を残す価値が高い変化を先に示すためである。
- **適用する経路**: worktree の実行、in-place の実行、`exec trial`、`exec worktree agent`、worktree で流す job。経路ごとに適用しない守りと、job の親子の分担は、仕様の「前提条件と事後条件」と「守りの一覧」に従う。
- **永続化点**: 残すのは止めた記録だけで、前の状態は残さない。記録先は仕様の「止めたときの表示と記録」に従う。

## 5. 守りごとの設計

止まる条件は仕様の「守りの一覧」を正本とし、ここでは採った理由・止めない変化・残る範囲だけを示す。

| 守り   | 採った理由                                                                                                                                                                                                           | 止めない変化                                                                                       | 残る範囲                                                                                                                                    |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `G-01` | 名簿の値は起動コマンドへそのまま展開される。保護対象の書き込みの境界だけに頼らず、型も確かめる                                                                                                                       | なし                                                                                               | 展開の直前の再検証は `nickname` だけである。ほかの値は読み込みの時の schema の検証に依る                                                    |
| `G-02` | 親から継いだ Git の環境変数は、Git の対象を別の置き場へ向ける。`.env` は ignore 済みで、変更の一覧にも保護対象にも出ない                                                                                             | 止めない（渡さない・取り込まない）                                                                 | shell と npm script が直接起動する Git は、静的な検査の外である                                                                             |
| `G-03` | 共有の設定は、止めた理由を記録する Git でも読まれる。環境変数からの設定は設定ファイルより優先される                                                                                                                  | 止めない（無効にする）                                                                             | 無効にするのは `core.fsmonitor` だけである。コマンドを指すほかのキーは `G-05` で止める                                                      |
| `G-04` | `.git` を向け直すと、次の Git が別の置き場の設定を読む。Git で確かめると手遅れになる                                                                                                                                 | なし                                                                                               | 比べるのは、agent が使うと runner が知っている作業ツリーだけである                                                                          |
| `G-05` | global と共有の設定は、Git が起動するコマンドを選ぶ                                                                                                                                                                  | 並行の作業が普通に行う設定の追加と削除、表示用の値、Dev Container のつなぎ直しによる決まった形の値 | 設定が指す外のファイルの中身と system の設定は比べない                                                                                      |
| `G-06` | runner と hook が起動するものと、次の agent の許可を、どの provider でも同じ条件で守る。内容で比べるため、ignore 済みの手元の設定も対象にできる                                                                      | 起動の前からあって変わらない手元の設定、固定の一覧にある既知の生成物                               | 一覧は分かっている経路を並べたもので、網羅ではない。比べない場所は「保護対象と生成物の比較の細目」に示す                                    |
| `G-07` | provider によっては書き込みをパスで絞れないため、product のリポジトリの変更の一覧を前後で比べる                                                                                                                      | 起動の前からあった変更                                                                             | project のリポジトリでの review の変更は、この守りでなく `G-11` が止める                                                                    |
| `G-08` | 統合先に入る commit を runner のものだけにする。参照・stash・hook は共有のため、Git の記録で agent の操作と並行の作業を見分ける                                                                                      | 「Git の環境と状態の比較の細目」の表に示す                                                         | 同じ章の「残る範囲」に示す                                                                                                                  |
| `G-09` | agent は自分で Git を起動し、親検証の中の Git は SpecDojo から見えないため、起動そのものをやめる                                                                                                                     | なし                                                                                               | 及ぶのは、変化を見つけた run とその子だけである                                                                                             |
| `G-10` | agent 自身の commit と、再開をまたいで残った変更を、統合の直前に確かめる                                                                                                                                             | 人の実行（`execution: human`）                                                                     | in-place の実行と job には無い。同じ変化は、各試行の `G-06` と、`G-08` の `HEAD` が止める                                                   |
| `G-11` | 書き込みをパスで絞れない provider でも、統合に入る範囲を plan で決める                                                                                                                                               | 人の schedule のタスク。in-place では、起動の前からあった変更                                      | 除外リストで判定する経路では、範囲の外の変更が残りうる。扱いは「commit の範囲の決め方」に示す                                               |
| `G-12` | `ready` は人の承認の記録である。agent 自身の commit は `G-08` が止めるため、runner の commit の前で止める                                                                                                            | 人の実行、`docs/` の外、もとから `ready` のもの、run の plan・result と派生ビュー                  | job の中でコマンドが自分で commit した昇格は、親の commit の対象に現れない。その commit を作った run の守りと、統合の前の review で確かめる |
| `G-13` | agent を待たない処理の途中で、並行する run が変えた設定に気づくため                                                                                                                                                  | `G-05` と同じ                                                                                      | 「commit と統合の前の比べ直し」に示す                                                                                                       |
| `G-14` | 再開した run は前の状態を持たないため、`.git` が元の置き場の直下を指すことを、ファイルの配置だけで確かめる。主の作業ツリーの中に置いた worktree の `.git` が消えた場合も、Git が主のリポジトリを対象に動くため止める | なし                                                                                               | in-place の実行には適用しない。設定の変化は、後のコマンドでは確かめない                                                                     |

### 5.1. commit の範囲の決め方

worktree の全域に書き込める provider では、review の agent による成果物の変更と、edit の agent によるタスクの外の変更を、provider の側で防げない。そのため runner が commit の範囲を判定する。許可リストで判定する経路は、範囲の外の変更が 1 件でもあれば止まる。除外リストで判定する経路は、`targets` や個票の範囲の外というだけでは止まらないため、登録簿の edit は個票の確認と review で、job の出力は統合の前の review で範囲を確かめる。

| 由来・execution / mode                                  | 方式                 | commit の範囲                                                                                                                                                                                                       |
| ------------------------------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| agent / review（schedule・register）                    | 許可リスト           | 対象 task の result と、その run の記録                                                                                                                                                                             |
| schedule の agent / edit                                | 許可リスト           | 対象 task の result、plan frontmatter の `targets` から解決した成果物パス                                                                                                                                           |
| schedule の human / edit                                | 選択だけ（止めない） | 対象 task の result、result frontmatter の `targets` から解決した成果物パス                                                                                                                                         |
| schedule の edit（maintenance / bootstrap 系 approach） | 許可リスト           | 上記に加え、型のディレクトリ（rulebooks / recipes / samples / templates）                                                                                                                                           |
| register の edit                                        | 除外リスト           | 除外の一覧と、新規ファイルで止まる条件は [[specdojo:exec-worktree-guide\|exec worktree運用ガイド]] の「commit」に従う。`targets` を宣言していても同じ                                                               |
| job の `command`                                        | 除外リスト           | register の edit と同じ場所に加え、実行記録の下と、`task.paths` が宣言するプロジェクトのリポジトリのパスの下に、新規ファイルを置ける。コマンドが起動した run の実行記録も含む。追跡済みのファイルの変更は判定しない |
| job の `edit`                                           | 除外リスト           | `command` と同じ。ただし、ほかの run の実行記録の変更は範囲の外とする                                                                                                                                               |
| job の `review`                                         | 許可リスト           | その run の実行記録だけ                                                                                                                                                                                             |

範囲の導出は次のとおりとする。

- **読む版**: agent の mode・approach・`targets` は、agent の起動の前に runner が commit した `HEAD` 側の plan から読む。agent 自身の commit は `G-08` が統合の前に止めるため、agent は範囲を変えられない。human は plan を持たず、敵対する agent もいないため、`HEAD` 側の result から読む。
- **`targets` の解決**: `HEAD` 側の doc-index でパスへ解決し、未登録なら成果物カタログ（`dct-*.yaml`）が宣言するパスを使う。どちらでも解決できない ID は `unresolved target doc id` を出力し、個別のパスの許可を加えない。型のディレクトリの許可は、ID の解決と独立して効く。
- **範囲に加えないもの**: `retrofit` の `evidence_refs` は読み取り専用の入力で、許可に変換しない。`bootstrap` と `*-maintenance` でも、成果物カタログ・schema・文書サイトの型のメニューは一括で許可しない。ほかの成果物や runner の動作へ影響するため、`targets` に明示したものだけを対象にし、対象外の変更は申し送りで別に扱う。`task.paths` は job が調べる対象も指すため、許可リストには使わない。
- **除外リストとの関係**: 除外リスト（`plan.md`、対象 run 以外の実行記録など）は、許可リストの内側でも適用する。
- **判定できないとき**: agent の plan（human では result）が `HEAD` に無く、task を識別できない場合は、除外リストで判定する。CLI の経路では runner が必ず先に commit するため、agent はこの分岐を起こせない。

止めたときの動きのうち、経路に固有のものは次のとおりとする。機構名・表示・記録先は仕様の「止めたときの表示と記録」に従う。

- worktree では、`commit-scope: integration blocked; paths=<対象パス>; <件数> non-target changes (worktree kept)` の 1 行を出す。見張りが行の先頭を読むため、`commit-scope:` は変えない。再開の時も同じ検査を適用する。
- in-place の `--register-commit` では、`commit-scope: commit blocked; …` の行を出し、commit せずに項目を `waiting` にする。
- job の出力の review が、review の記録のほかを変えたときは、その変更を commit に入れず、verdict を `changed-during-review` にして統合しない。

agent に `git commit` を許可しない規則は `scp-GIT-004`、provider ごとの設定は [[sysd-agent-settings|エージェント実行・共通設計]] の子設計に従う。

### 5.2. 保護対象と生成物の比較の細目

次のパスを、provider によらず agent の書き込みの禁止の対象とする。正本は `src/exec/agent-protected-config.ts` の固定の定義（`PROTECTED_DIRECTORY_PREFIXES` など）である。比較と commit の前の再検査は `agentProtectedConfigPaths()` で同じ判定を使う。

#### 5.2.1. runner と hook が起動するもの（種類 A）

- `package.json`、`.npmrc`
- lefthook が自分で読む設定。`lefthook`・`.lefthook`・`.config/lefthook` と、それぞれに `-local` を付けた名前の、`.yml`・`.yaml`・`.json`・`.jsonc`・`.toml`。`.config` をリンクに替えることも含む。`extends` が指すファイルは対象外とする
- `.lefthook/**`、`.lefthook-local/**`（lefthook の設定が `scripts` で名指しした script の既定の置き場。`source_dir` で別の場所にした script は対象外）
- `tools/specdojo-*.mjs`、`tools/install-lefthook.mjs`（配布する `lefthook.yml` が呼ぶスクリプトと hook の導入。`tools/` のほかのファイルは対象外）
- `node_modules/**`。前後で内容を比べるのは、`node_modules/specdojo`・`node_modules/@specdojo`・`node_modules/.bin` と、agent の起動の前に作業ツリーの直下の `package.json` が依存（`dependencies`・`devDependencies`・`optionalDependencies`・`peerDependencies`）に挙げていた package である。全体をたどると時間がかかるため、依存が持つ依存、入れ子の `package.json` の依存、cache は比べない。リンクで入れた package は、リンクの指す先だけを比べる
- どの階層に置いても、`.remarkrc*`、`.prettierrc*`、`prettier.config.*`、`.markdownlint-cli2.*`、`.markdownlint.js`・`.cjs`・`.mjs`。検査と整形の道具は、文書の場所から上へたどって設定を読み、設定に書かれたコードや plugin を実行する。規則の値だけを書く `.markdownlint.yaml` などは対象外とする
- `commitlint.config.*`、`.commitlintrc*`
- `.husky/**`

#### 5.2.2. agent の許可・規則・起動の設定（種類 B）

- `.specdojo/**`。agent の定義 `agent-members.yaml` と、ignore 済みの `specdojo.local.config.json` を含む
- `.agents/` の `rules/**`・`skills/**`・`plugins/**`・`agents/**`・`sidecars/**` と、`hooks.json`・`mcp_config.json`・`plugins.json`・`agents.json`・`skills.json`・`rules.json`・`workflows.json`。`.agents/` のほかのファイルは対象外とする
- `.agent/**`、`_agents/**`、`_agent/**`（Antigravity が `.agents/` と同じに読む別名）、`.gemini/**`
- どの階層に置いても、`.claude/skills/**`。Claude Code は下の階層の skill も読み、skill には hook と許可を書ける
- `.claude/**`、`.codex/**`、`.opencode/**`、`.github/agents/**`、`.github/copilot/**`、`.github/hooks/**`、`.github/extensions/**`、`.github/skills/**`。手元の設定（`settings.local.json`）も hook と許可を書けるため、ignore 済みでも対象とする
- `AGENTS.md`、`CLAUDE.md`、`GEMINI.md`、`.github/instructions/**`、`.github/copilot-instructions.md`
- `opencode.json`、`opencode.jsonc`、`.mcp.json`、`.github/mcp.json`、`.github/lsp.json`（provider が読み込む設定）

#### 5.2.3. 統合の後に広い権限で動くもの（種類 C）

- `.devcontainer/**`
- `.github/workflows/**`、`.github/actions/**`、`.gitlab-ci.*`、`.gitlab/ci/**`、`.circleci/**`、Azure Pipelines / Jenkins の設定

#### 5.2.4. 変更を確かめから隠せるもの（種類 C）

- どの階層に置いても、`.gitattributes`。確認の差分を隠せる

#### 5.2.5. 除外する生成物と、比べない場所

- **リンクへの置き換え**: `node_modules` を除き、保護するディレクトリと、その親の `.github`・`.agents`・`.gitlab` を、リンクかファイルに替えた場合も止める。前からリンクだったディレクトリは、リンク先のファイルの変化を検知しないことがある。
- **既知の生成物**: 次は、リポジトリの ignore 規則にも一致する場合だけ除外する。任意の ignore 対象を除外すると、agent が `.gitignore` と新しい設定を同時に作って回避できるため、固定の一覧（`GENERATED_PATHS`・`GENERATED_DIRECTORY_PREFIXES`）に限る。追跡済みでも生成物として扱う。
  - `.specdojo/doc-index.json`、`.claude/worktrees/**`
  - `.opencode/` の `.gitignore`・`package.json`・`package-lock.json`・`bun.lock`・`node_modules/**`（opencode が起動の時に作る）
- **`.opencode/package.json`**: opencode が次の起動で導入に使う設定でもあるため、除外するのは opencode が自分で書く分（`@opencode-ai/` の package の registry の版と、`name` などの説明の項目）だけとし、`scripts`・ほかの依存などの残りは比べる。
- **入れ子の `node_modules`**: どの階層でも守る設定も、入れ子の `node_modules` の中では対象外とする。リポジトリの文書には効かない。
- **本体の作業ツリーで探さない場所**: どの階層でも守る設定は、本体の作業ツリーに限り、起動の前から ignore 済みで追跡するファイルを含まない最上位のディレクトリ（`tmp/` など。`docs/` を除く）の中を探さない。大きいディレクトリで遅くなることと、ほかの作業の書き込みで止まることを防ぐ。範囲は起動の前に決めるため、agent が `.gitignore` を変えても増えない。run の作業ツリー（linked worktree）ではすべて探す。
- **探さない場所の使い方の制約**: 検査の対象の指定（`**/*.md` など）に、探さないディレクトリを含めない。in-place の実行の後にその下で Claude Code を使うときは、見覚えのない `.claude` が無いことを確かめる。

`pm-members.yaml` は schema が人だけを受け付ける通常の成果物のため、保護対象に含めない。親検証の前のテストのコードの検査は [[specdojo:exec-config-guide|exec設定ガイド]] の「親検証とテストのコードの検査」にあり、`nfr-sec-ex-001` を解消しない。

### 5.3. Git の環境と状態の比較の細目

#### 5.3.1. 環境の隔離

- agent と親検証の子のプロセスは、`gitEnvironment()` で `GIT_DIR`・`GIT_WORK_TREE` などのリポジトリ固有の環境変数を除いて起動する。除く変数の正本は `src/shared/git-environment.ts` の `GIT_LOCAL_ENV_VARS` である。Vitest も共通の setup で同じ変数を除くため、hook から流したテストは実リポジトリを参照しない。
- TypeScript から Git を起動する箇所は、構文木の検査で `gitEnvironment()` から作った `env` だけを許す。shell script と npm script はこの検査の外にある。今の hook の経路は Vitest の setup を通る。直接 Git を起動する経路を足すときは、入口で同じ変数を除く専用の検査も足す。
- SpecDojo が起動する Git は、環境変数からの設定で `core.fsmonitor` を `false` にする。人が使う `specdojo git` でも、監視による高速化は効かない。

commit と設定の変更を runner だけが行う規則と、fixture の identity の扱いは `scp-GIT-004` に従う。

#### 5.3.2. 比べる欄と止めない変化

`src/exec/agent-git-state.ts` が、各試行の直前と終了の直後の状態を比べる。

| 欄              | 止める変化                                                                                                                                                                      | 止めない変化                                                                                                                                                                                                                  |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `git-dir`       | `.git` の種類と中身、その指す先の Git ディレクトリと共有ディレクトリの実体のパス、Git ディレクトリの `commondir`・`gitdir`・`config.worktree` の変化                            | なし                                                                                                                                                                                                                          |
| `global-config` | Git が読む global の設定のファイルごとに、`include` の先も含めた値の変化                                                                                                        | VS Code が Dev Container へつなぎ直すときの、決まった形の `credential.helper` の書き直し                                                                                                                                      |
| `local-config`  | 共有の設定の値を、`include` の先も含め、順序と重複を保って比べた差分。起動の前からあり終了の後も残る branch の upstream の変更を含む                                            | VS Code が付ける表示用の `branch.*.vscode-merge-base`、run の間に作られた追跡 branch の設定と branch の削除に伴う設定の削除、remote の追加、`gh` が書く `remote.<name>.gh-resolved`                                           |
| `info`          | 共有の `.git/info/attributes` と `.git/info/exclude` の追加・削除と内容の変化                                                                                                   | なし                                                                                                                                                                                                                          |
| `HEAD`          | agent の worktree の commit と symbolic ref の変化                                                                                                                              | 別の worktree の commit                                                                                                                                                                                                       |
| `branches`      | 起動の前からある branch の移動のうち、reflog の記録が右の形でないもの（`git branch -f`、ローカルへの push、`git fetch <src>:<branch>`、メッセージのない `git update-ref` など） | branch の作成・削除。branch を checkout した worktree の中の Git コマンド（commit・merge・pull・rebase・cherry-pick・revert・am・reset）による移動。runner が `exec:`・`specdojo:` で始まる reflog を付けて行う統合と畳み込み |
| `tags`          | 起動の前からある tag の移動と削除                                                                                                                                               | tag の作成（リリースや fetch）                                                                                                                                                                                                |
| `stash`         | agent の worktree の branch から積まれた stash                                                                                                                                  | ほかの branch から積まれた stash、stash の取り出しと削除                                                                                                                                                                      |
| `hooks`         | hook の置き場（共有の `.git/hooks` または `core.hooksPath`）の直下のファイルの追加・削除と、内容・実行権限の変化                                                                | Git が起動しない `*.sample` と `*.old`、同じ内容での入れ直し、次に示す lefthook のパスだけの変化                                                                                                                              |
| `index`         | agent の worktree の index で、assume-unchanged または skip-worktree の印が付いた・外れたパス                                                                                   | stage の内容、読み取りのコマンドによる index の更新、ほかの worktree の index                                                                                                                                                 |

欄ごとの判定で、表だけでは決まらない点は次のとおりとする。

- **global の設定のファイル**: `$XDG_CONFIG_HOME/git/config`（既定は `~/.config/git/config`）と `~/.gitconfig` の両方を比べ、`GIT_CONFIG_GLOBAL` があればそのファイルだけを比べる。`git config --global --list` は、両方あると片方しか示さないため使わない。無いファイルは空と同じに扱う。Windows で `HOME` が無いときは、Git for Windows と同じ順で決める。
- **`credential.helper`**: VS Code が書く形に一致する値だけ、VS Code server の commit と接続の UUID を伏せてからハッシュを取る。ほかの部分の変化、ほかの形への変化、値の追加と削除は止める。
- **index の印**: 印は、編集したファイルを「変更なし」と報告させ、runner の確かめから隠す。stage の内容は、runner が commit の前に自分で stage し直すため比べない。
- **lefthook のパス**: hook の中の実行ファイルの絶対パスは、別の worktree から入れ直すと変わる。変化がそのパスだけで、前後とも lefthook の package の決まった形であり、新しいパスがリンクの先も含めて agent の使う worktree の外にあり、中身が起動の前に主の作業ツリーにあった同じ package の実行ファイルと同じ場合だけ止めない。主の作業ツリーで動かす in-place の実行では、主の実行ファイルも agent の作業ツリーの中にあるため、そこへ向け直す変化も止める。

#### 5.3.3. Git を流す前の確かめ

`git-dir`、`global-config`、`local-config` と `info` の `attributes` の順に、ほかの確かめより先に比べ、見つけた欄をすべて示す。

- `git-dir` は Git を起動せずに読む。後の 2 つには、設定と参照の一覧を読むだけで、設定が指すコマンドを起動しない Git だけを使う。`.git` か global の設定が変わっていたときは、agent の起動の前に記録した Git ディレクトリを使わせ、書き換えられた `.git` は読ませない。
- 先に比べる理由は、`core.attributesFile` と `filter.<name>.clean` などを書くと、止めた理由を記録する `git status` や `git diff` が、設定されたコマンドを起動するためである。
- 共有の設定の変化が、コマンドを起動しないキー（`user.name`・`user.email` と、branch の `remote`・`merge`・`rebase`・`description`）だけのときは、ほかの確かめを済ませてから止める。
- `G-04`・`G-05` で止めたときは、同じ試行で保護対象の設定も変わっていても、その差分は記録しない。

#### 5.3.4. Git を流さない状態

Git を流さない範囲と、残せる記録・残せない記録は、仕様の「Git を流さない状態」に従う。設計に固有の点は次のとおりとする。

- **子への引き継ぎ**: 置き場と理由を環境変数 `SPECDOJO_REFUSED_GIT` で渡す。run が自分で設定するもので、手で設定しない。
- **状態の記録**: `sync` が無効な project では、Git を使わずにイベントと個票のファイルへ書く。有効な project では専用の branch への記録に Git が要るため、書かずに、残せなかった記録と再開のコマンドを示す。
- **起動しないもの**: 次の agent に加え、親検証、統合の後のビルド、依存の導入、job のコマンドを起動しない。Git を使うかを SpecDojo が知りえないためである。
- **並行する run**: 自分の agent の終了の後の比較か、commit と統合の前の比べ直しで、それぞれ止まる。
- **job の親**: 子から引き継がれないため、子の終了の後に自分で同じ比較をする。
- **run を順に起動する側**: `exec queue`・routine・watch は比べない。続く段は人が止める。

設定の確かめ方と戻し方は、仕様の「再開」と [[specdojo:exec-operation-guide|exec運用ガイド]] の「Git状態変更を検知した場合の復旧」に従う。

#### 5.3.5. commit と統合の前の比べ直し

比べる相手は、run のプロセスが、その作業ツリーで最初の agent を起動する前に読んだ値である。agent を起動せずに commit や統合から再開した run は、最初の比べ直しの時に読み、次の比べ直しから比べる。時点は次のとおりとする。

- commit の段の最初の Git の前と、リポジトリごとの commit の前
- 統合の段の最初の Git の前と、リポジトリごとの統合の前（統合のロックを取った後）
- in-place で流す登録簿の run では、`--register-commit` の commit の前
- worktree で流す job では、job の出力の commit の前、review の記録の commit の前、統合の前

止める変化と止めない変化は「Git を流す前の確かめ」と同じだが、コマンドを起動しないキーだけの変更は止めず、変わった後の値で commit する。止める変化は、agent が書いた設定と見分けられないため、利用者が行ったものでも止める。利用者が自分で変えた設定なら、戻さずに再開すれば、再開したプロセスがその時の値を読み直す。

比べ直さないものは次のとおりとする。

- hook・branch・tag・stash と、commit や統合の Git が動いている間の変化
- `exec trial`、grade の実行、手で流す `exec worktree commit`・`exec worktree merge`（比べる相手を持たない）

所要時間は、1 リポジトリの 1 回がおよそ 25 ミリ秒である（2026-12-29 の実測）。

#### 5.3.6. 残る範囲

agent が runner と同じ権限でコードを実行できる環境では、前後の比較は回り込める。次は種類で、網羅ではない。個別の例は追加せず、新しい経路は `CONTRIBUTING.md` の基準で扱う。

- **見つけられない変更**:
  - 並行の作業が普通に行う形をした、参照・stash・設定の変更と、agent の worktree の外で行った操作
  - reflog を残さないリポジトリでの branch の移動と、detached HEAD から積んだ stash
  - 設定や hook が指す、比較の対象の外にあるファイルの中身
  - remote 追跡の参照、`refs/replace`、notes、system の設定
- **agent の変更でなくても止まる操作**（run の間に人や並行の作業が行うもの）:
  - branch を外から動かす操作（`git branch -f`、`git fetch origin <branch>:<branch>`）、既存の tag の付け替えと削除、既存の branch への upstream の設定（`git push -u` など）
  - global の設定と、`.git/info/attributes`・`.git/info/exclude` の編集
  - 内容の違う hook の入れ直しと、比べる package の中身が変わる依存の更新
  - in-place の実行では、同じ作業ツリーでの stash、index の印の付け外し、Claude Code の許可の保存による `.claude/settings.local.json` の書き換え

### 5.4. 停止の記録

`src/exec/protection-handoff.ts` が、止めた時点で result の申し送りへ、機構名、標準エラーと同じ 1 行の理由、対象、次の内容を書く。

| 機構名                                                    | 対象に添える内容                                                                                                                                                                |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `agent-config-write`                                      | 対象パスの提案差分。未追跡と確かめた新規ファイルは、今の内容を追加行として書く。Git の失敗で差分を取れないときは、ファイルの全文で代えず、取れなかった事実と理由だけを書く      |
| `agent-git-state-write`                                   | 欄ごとの前後の要約。branch は判定に使った reflog のメッセージ、stash は積まれた entry も示す。`git-dir` は Git を流さずに読んだ前後だけとし、`config.worktree` の中身は出さない |
| `review-product-write`・`commit-scope`・`ready-promotion` | 次の操作だけ。成果物の中身は result へ写さない                                                                                                                                  |

伏せる値、agent の記入の扱い、再び止めたときの置き換え、result を持たない経路の記録先は、仕様の「止めたときの表示と記録」に従う。result に申し送りの節が無ければ、末尾に専用の節を足す。frontmatter とほかの節は変えないため、未記入の result を `blocked` として扱う判定には影響しない。記録できない場合も、止めることと終了コードは変えない。

### 5.5. 起動する値の検証

`nickname` は `providers.<provider>.command_template` の `{nickname}` へエスケープせずに展開され、shell（Windows では Git for Windows の `bash.exe`）で実行される。これを次の 3 層で防ぐ。

- 書き込みの境界: agent の定義を、保護対象の `.specdojo/agent-members.yaml` に置く。
- 入力の検証: `loadMemberRoster` が `agent-members.schema.yaml` で検証し、`^[a-z0-9][a-z0-9_-]{0,62}$` に一致しない `nickname` を拒む。
- 展開の直前の再検証: `resolveMemberCommand` が同じパターンで確かめる。

パターンは `agent-members.schema.yaml`・`pm-members.schema.yaml`・再検証の 3 か所で同一に保つ。

## 6. 脅威・要件・守り・テスト・コードの対応

「対応」の欄は、守りとテストの両方を確かめられたものを「あり」、どちらかが欠けるものを「未対応」とする。テストのパスは `tests/src/` からの相対、コードのパスは `src/` からの相対で示す。守りの欄の「（他）」は、本書の守りでなく、仕様の「本機能が担わない要件」の担う先が実現するものである。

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

照合で分かった食い違いは、守りとテストの欠けを実装で埋め、記録先の無い停止は要件と仕様の範囲を直して解消した。経緯と理由は [[prj-0001:pjr-kbh3-execution-guard-gaps-decision|PJR-KBH3]] を、その後に分かった job の commit の欠けは [[prj-0001:pjr-xse3-job-commit-guards|PJR-XSE3]] を参照する。

決定のうち、守りの実装を変えるときに保つ制約は次のとおりとする。

- in-place の実行と job の commit にも、worktree の commit と同じ判定の関数を使い、経路ごとに判定を持たない。
- 機構名は、標準エラーと申し送りで 1 つにそろえる。
- `G-14` の停止は標準エラーだけに示し、信頼できない置き場にある result へ書き足さない。

## 8. 残る弱点

種類と対策だけを示す。個別の経路は、`SECURITY.md` に従う非公開の報告で扱う。

| 種類                                                | 当たる守り・要件       | 対策                                                                                                                                                                                                                                         |
| --------------------------------------------------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 実行中に起きて戻せないこと                          | すべて（T-13）         | sandbox を持つ provider、認証情報を置かない Dev Container。SpecDojo の守りにしない                                                                                                                                                           |
| runner と同じ権限での、比較の回り込み               | 各試行の比較（T-12）   | 同上と、統合の前の差分の確認。SpecDojo だけでは無くせない既知の限界として扱う                                                                                                                                                                |
| 親検証による、agent の書いたコードの実行            | `nfr-sec-004`          | 例外 `nfr-sec-ex-001` の代替統制。失効日は未決で、[[prj-0001:pjr-mtkx-isolated-test-execution-design\|PJR-MTKX]] の設計を見て PO が決める。判断の時機と、決まるまでの判定は [[nfr-security-safety\|機密性・安全性要件]] の「例外運用」に従う |
| 比べ直しの対象と時点の外の、並行する run による変化 | `G-13`・`nfr-sec-005`  | 設定の変化で止まった後は、原因を除くまで、ほかの run と登録簿のコマンドを流さない。統合の前の差分の確認                                                                                                                                      |
| 除外リストで判定する経路での、範囲の外の変更        | `G-11`・`nfr-sec-010`  | 「commit の範囲の決め方」に示す確認と review                                                                                                                                                                                                 |
| 見分けの基準を装う変更                              | `G-05`・`G-08`         | 基準を狭く保ち、足すときは「Git の環境と状態の比較の細目」の「残る範囲」を合わせて直す。統合の前の差分の確認                                                                                                                                 |
| 一覧に無い設定と、比べない場所                      | `G-06`                 | 新しい経路は [[prj-0001:pjr-k34b-agent-guard-responsibility-and-criteria\|PJR-K34B]] の基準で種類に当てはめ、`CONTRIBUTING.md` の対応基準に従う                                                                                              |
| agent でない操作で止まること                        | `G-05`・`G-06`・`G-08` | 止めたままにし、原因を確かめて再開する。繰り返すものは、止めない変化の基準を見直す                                                                                                                                                           |

## 9. 失敗時・再実行

- **守り自身の失敗**: 前の状態や判定を取れないときは、変わったものとして扱う側へ倒す。Git による ignore の判定が失敗したときは、設定として働かない `.specdojo/doc-index.json` だけを除外し、ほかは保護する。子へ渡す Git を流さない範囲を読めないときは、すべての置き場で流さない。
- **止めた後の状態と再開**: 仕様の「前提条件と事後条件」と「再開」を正本とする。守りは再開した run でも同じ条件で働き、原因を除かなければ、同じ守りが止める。

## 10. 検証観点・関連文書

制約ごとの確認方法は次のとおりとする。単体は `npm run test:unit`、統合は `npm run test:integration` で流す。挙げたケースがすべて実行されて成功し、期待結果のとおりであることを合格とし、ケースが無い・飛ばされた場合は合格としない。パスは `tests/src/` からの相対で示す。受入の観点（`V-01`〜`V-13`）は仕様の「検証・受入観点」を正本とする。

| 設計制約                                                                   | 確認方法       | 対象のファイルとケース                                                                                                                                                                                                                                                                                                                                                                        | 期待結果                                                                                                    |
| -------------------------------------------------------------------------- | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| 名簿の値は、読み込みの時と展開の直前に検証する（`G-01`）                   | 単体           | `exec/run/inplace.test.ts` の `reports an agent registry schema error instead of replacing it with nickname not found`、`exec/agent-config-command.test.ts` の `rejects a nickname carrying shell metacharacters before building a command`・`rejects a nickname that violates the schema pattern`                                                                                            | 型に合わない値で、agent のコマンドを組み立てずに止まる                                                      |
| Git の起動は、隔離した環境だけで行う（`G-02`）                             | 単体           | `shared/git-environment-isolation.test.ts` の `TypeScript から git を起動する箇所はすべて gitEnvironment() を使う`                                                                                                                                                                                                                                                                            | 隔離していない起動が 0 件                                                                                   |
| `.git` と設定の確かめは、ほかの Git より前に行う（`G-04`・`G-05`・`G-14`） | 統合           | `exec/agent-env-and-shared-config.integration.test.ts` の `does not run a filter of the shared config while recording a block`・`does not run a filter of the global config while recording a protected change`・`reports $fields when .git changed together with a config`、`exec/agent-git-pointer.integration.test.ts` の `refuses a redirected worktree when a later command looks it up` | 目印を残すコマンドが起動しない。変わった欄がすべて示される                                                  |
| Git を流さない範囲が、子のプロセスへ引き継がれる（`G-09`）                 | 単体・統合     | `shared/git-pointer-refusals.test.ts` の `passes on a refused root, and a refusal everywhere, with their reasons`・`starts no build, validation or runner process where Git is refused`、`exec/agent-config-block-record.integration.test.ts` の `claims no further task after the Git config changed`                                                                                        | 流さない置き場で、ビルド・親検証・次のタスクが起動しない                                                    |
| 保護対象の判定を、各試行の比較と commit の前で共有する（`G-06`・`G-10`）   | 単体・統合     | `exec/agent-protected-config.test.ts` の `stops hook scripts at the pre-integration recheck regardless of ignore rules`、`exec/worktree-ops.integration.test.ts` の `blocks protected config changes even for a register-originated exclusion-list task`・`blocks protected config changes already committed by an agent`                                                                     | 同じパスが両方で止まる                                                                                      |
| review の段は、product のリポジトリを変えない（`G-07`）                    | 統合           | `exec/review-product-write.integration.test.ts` の `stops with the mechanism name on standard error and in the handoff of the result`・`does not stop on a change that was in the product repository before the stage`                                                                                                                                                                        | review の変更は機構名と対象を残して止まり、前からあった変更では止まらない                                   |
| 並行の作業が普通に行う変化では止めない（`G-08`）                           | 統合           | `exec/agent-git-state.integration.test.ts` の `does not stop on what parallel runs, the runner and people ordinarily change`・`names only the changes that stop the run`、`exec/agent-git-state-lefthook.integration.test.ts` の `does not stop when another run reinstalls the hooks from its worktree`                                                                                      | 止める変化の欄だけが示される                                                                                |
| worktree の commit で、範囲と昇格を確かめる（`G-11`・`G-12`）              | 統合           | `exec/worktree-ops.integration.test.ts` の `blocks a review task that tampers with a deliverable`・`blocks edit commit, merge, and removal while retaining non-target changes and evidence`・`blocks register commits until non-target additions are reviewed`・`blocks committing when an agent flips an existing deliverable from draft to "ready"`                                         | 範囲の外の変更と `ready` への昇格で止まり、worktree が残る                                                  |
| in-place の commit でも、範囲と昇格を確かめる（`G-11`・`G-12`）            | 統合           | `exec/run/register-inplace-guards.integration.test.ts` の `stops on a new file outside the places a register task may add files to`・`stops when the agent promotes a document to "ready"`・`does not stop on changes that were in the working tree before the agent started`                                                                                                                 | 範囲の外の変更と `ready` への昇格で止まる。起動の前からあった利用者の変更では止まらない                     |
| job の commit でも、設定・範囲・昇格を確かめる（`G-11`〜`G-13`）           | 統合           | `exec/run/job-commit-guards.integration.test.ts` の `guards before the commit of a worktree job run` の全ケース、`exec/job-worktree.integration.test.ts` の `commits nothing when the global Git config changed while the job ran`                                                                                                                                                            | 設定の変化、範囲の外の変更、`ready` への昇格で止まる。採点・登録簿の実行・棚卸しの job の出力では止まらない |
| commit と統合の直前に、設定の変化で止まる（`G-13`）                        | 統合           | `exec/git-config-recheck.integration.test.ts` の `does not commit after the $name config changed`・`does not integrate after the config changed between the commit and the merge`・`goes on after what parallel runs and the user ordinarily change`                                                                                                                                          | 目印を残すコマンドが起動せず、commit と統合が行われない。並行の作業が普通に行う変化では止まらない           |
| 記録に認証情報の値を残さない                                               | 単体・統合     | `exec/agent-protected-config.test.ts` の `hides known credential forms in other files and every value of a personal file`、`exec/handoff.test.ts` の `rejects a patch with redacted values (%s)`、`exec/agent-git-state.integration.test.ts` の `stops on a global config change without keeping or printing values`                                                                          | 値が伏せられ、伏せた差分は適用できない                                                                      |
| 守りを設定から解除できない                                                 | 統合・レビュー | `exec/protection-not-configurable.integration.test.ts` の全ケース。保護対象と比較の定義を変える変更では、設定・引数・環境変数からの入口が増えていないことも確かめる                                                                                                                                                                                                                           | 解除の指定が起動の前に拒まれるか、与えても保護対象の変更で止まる。入口が 0 件                               |
| 配布する設定に、確認の回避と範囲を限らない書き込みが無い                   | 単体           | `exec/distributed-permissions.test.ts` の `%s has zero distributed settings with bypass or unrestricted writes`                                                                                                                                                                                                                                                                               | provider ごとの違反が 0 件                                                                                  |

| 種別         | 参照先                                                                                             | 確認事項                                               |
| ------------ | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| 全体入口     | [[sysd-index\|システム設計索引]]                                                                   | 保護の実装とテストの変更の入口                         |
| 横断ルール   | [[sysd-cross-cutting-policy\|システム設計横断ルール]]                                              | `scp-SEC-001`・`scp-SEC-002`・`scp-GIT-004`、確認群 V1 |
| 重要フロー   | [[sysd-critical-flows\|システム設計重要フロー]]                                                    | commit・統合の順序と、止まった後の状態                 |
| 要件         | [[nfr-security-safety\|機密性・安全性要件]]                                                        | 要件、脅威、例外運用                                   |
| 仕様         | [[sf-execution-guard\|システム化機能（実行の守り）]]                                               | 守りの時点・条件・表示・再開、受入の観点               |
| 共通設計     | [[sysd-agent-settings\|エージェント実行・共通設計]]                                                | provider 別の許可の設定（第一層）                      |
| 判断記録     | [[prj-0001:pjr-k34b-agent-guard-responsibility-and-criteria\|PJR-K34B]]                            | 受け持ちの分担と守りの 4 種類                          |
| 利用者の設定 | [[specdojo:exec-config-guide\|exec設定ガイド]]                                                     | 実行環境と provider の選択、親検証と設定変更への対応   |
| 運用手順     | [[specdojo:exec-operation-guide\|exec運用ガイド]]、[[opr-incident-response\|運用手順（障害対応）]] | 止まった後の一次対応、確かめと再開                     |
| テスト設計   | [[cbt-contracts\|契約一覧]]、[[sac-security-safety\|機密性・安全性の受入条件]]                     | 要件 ID ごとの契約の行と、合否の判定記録               |
| 運用方針     | `opd-access-management`（未作成）                                                                  | 認証情報の置き場                                       |

## 11. 未決事項

本書が決める未決事項はない。例外 `nfr-sec-ex-001` の失効日は要件の側の未決事項で、「残る弱点」に示す。
