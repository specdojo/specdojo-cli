---
specdojo:
  id: sysd-critical-flows
  type: architecture
  status: ready
  owner: ARC
  rulebook: specdojo:sysd-critical-flows-rulebook
  part_of:
    - sysd-index
  based_on:
    - sysd-index
---

# SpecDojo システム設計重要フロー

## 1. 概要（対象・運用方針）

順序、排他、再実行、監査、人間承認を誤ると成果物・task 状態・参照整合性を損なう5フローを扱う。限られた参加者が判断と復旧を引き継げるよう、境界・永続化点・失敗時保持・再開条件を共有する。通常の単一 task の操作説明と provider 固有の設定値は対象外とする。

実装・設定・schema・構文の正本は [[sysd-index|システム設計索引]] から辿る。本書の図と受入条件は設計要求であり、実装適合や運用開始の承認済み証跡ではない。

PR の actor、raw provider signal、作業パス、実行証跡には個人情報・非公開情報が混入し得るため、公開版へ転記しない。

状態・権限は [[stsd-task-execution|タスク実行状態遷移仕様]] を正本とする。Ready は実行候補、resume は保持した試行の継続、本書の「完了」と complete は [[cdfd-exec-cycle|実行サイクル]] の作業完了（`P-07-04`）を指す。人間による成果物の成熟度・完了確定とは区別する。

## 2. 重要フロー一覧（最大5件）

| Flow ID | フロー名                        | 事故論点                      | 利用者・運用者（Role code）          | 放置時の業務影響                                     | 期待効果・通常処理より優先する理由                                       |
| ------- | ------------------------------- | ----------------------------- | ------------------------------------ | ---------------------------------------------------- | ------------------------------------------------------------------------ |
| scf-001 | PRによる留保事項承認とmain昇格  | 職務分離・監査・誤昇格        | 作成者 DEV、承認者 PO、進行管理 PM   | 未承認の判断が共有され、利用側が誤った前提で着手する | 最新差分と人間承認を対応付ける。通常 commit より共有範囲が広い           |
| scf-002 | task worktreeの分離・統合・保持 | 変更競合・部分統合・変更消失  | 実行管理 PM、設計確認 ARC、復旧 OPS  | 完了表示と成果物が食い違い、引継ぎや再作業が増える   | 統合後の完了と失敗時保持を保証する。通常編集と異なり複数の保存境界を持つ |
| scf-003 | register ID採番と衝突復旧       | 一意性・参照整合性・再実行    | 登録利用者 BA、登録管理 PM、復旧 ARC | 別の判断・作業へ誤接続し、履歴を追えなくなる         | 個票と参照を一貫して復旧する。単票編集より影響範囲が広い                 |
| scf-004 | agent worker poolの並列実行     | 排他・順序・重複claim         | 実行管理 PM、開発 DEV、運用 OPS      | 重複作業や依存順違反で参加者負荷と利用費用が増える   | 枠内の実行と直列統合を分ける。単発実行にはない競合がある                 |
| scf-005 | provider利用制限からの延期再開  | 外部障害・重複再開・無限retry | 実行利用者 DEV、運用 OPS、計画 PM    | 無駄な再試行と停止の見落としで費用・待機負荷が増える | 根拠のある時刻と排他条件で再開する。通常失敗と異なり外部制限が継続する   |

scf-002 の成果確認は、[[cdfd-overview|全体概要]] の P-07 に従い、各 task に割り当てられた owner の Role code で特定する。

## 3. フロー詳細（IDごと）

図中の実線は同期の要求・結果確認、破線は非同期の実行・通知・後続照合を示す。subgraph は人間、外部サービス、CLI 内部、Git／ファイル保存の境界である。外部メッセージブローカーや常駐 API は置かない。

### 3.1. scf-001: PRによる留保事項承認とmain昇格

- **目的・起動**: 留保事項または project 昇格の候補差分がそろったとき、作成者と承認者を分離して共有する。
- **範囲・入出力**: 入力は対象判断 ID・head SHA・検証結果、出力は承認 review・merge SHA・個票の証跡。通常の agent commit は対象外。

```mermaid
flowchart LR
  subgraph H[人間]
    A[作成者 DEV]
    P[最終承認 PO]
  end
  subgraph X[外部 Git hosting]
    R[PR番号 / head SHA]
    B[保護条件 / required review]
  end
  subgraph G[Gitと登録簿]
    M[(main / merge SHA)]
    D[(判断ID / PR証跡)]
  end
  A -->|差分提出| R
  R -.->|レビュー依頼| P
  P -->|最新SHAの承認| B
  R --> B
  B -->|検査成功後merge| M
  M -.->|PR番号とSHAを転記| D
```

- **永続化点・再実行**: review、merge commit、個票の承認節。新規 commit で旧承認を無効化し、同じ PR URL／SHA の証跡を重複登録しない設計とする。
- **失敗・再開**: reviewer、検証、comment 解決が不足すれば merge しない。merge 後の証跡不足は統合済み状態を保持し、PM が転記を補う。誤 merge は履歴削除でなく是正差分を人間が確認する。
- **受入 AC-01**: PO が最新 head SHA と作成者以外の承認者を確認でき、承認不足なら昇格できない。PM が merge SHA から対象個票へ戻れる。

### 3.2. scf-002: task worktreeの分離・統合・保持

- **目的・起動**: worktree 経路の edit task が claim されたとき、変更を分離し、統合後に完了を記録する。
- **範囲・入出力**: 入力は project 修飾 task ID・checkpoint・許可対象、出力は task commit・統合結果・event。worker 選択は scf-004 へ委ねる。

```mermaid
flowchart LR
  subgraph C[SpecDojo CLI内部]
    S[runner / project IDとtask ID]
    V[検証 / 許可範囲確認]
    I[lock下の直列統合]
  end
  subgraph X[外部 agentプロセス]
    A[分離編集 / task ID]
  end
  subgraph G[ローカルGitとファイル]
    W[(task worktree / branch / base SHA)]
    D[(project develop / merge SHA)]
    E[(resultとevent)]
  end
  S -->|checkpointと準備| W
  W -.->|実行入力| A
  A -.->|終了結果と差分| V
  V -->|pass / task commit| I
  I -->|merge確認| D
  D -->|統合成功後complete| E
  V -->|失敗時保持| W
  I -->|競合時保持| W
```

- **永続化点・再実行**: checkpoint、task commit、result、統合の commit、event。branch と path は project 修飾 task ID に対応させ、resume では保持環境と現在の claim を照合する。未統合差分を含む環境を新規実行の残骸として自動破棄しない。
- **失敗・再開**: 準備失敗では実行を始めず今回の claim を release する。検証失敗・許可範囲逸脱・競合では worktree／branch／未統合 commit を保持する。ARC が対象と統合先を確認し、人間の競合解消と再検証後に統合を再開する。
- **受入 AC-02**: 各 task の owner ロールが成功時に成果物・result・merge SHA を確認できる。失敗時は complete がなく、OPS が保持パスと停止段階を特定できる。

### 3.3. scf-003: register ID採番と衝突復旧

- **目的・起動**: 個票追加または ID／命名衝突検出時に、同一言語・Unit 内の一意性と参照を守る。
- **範囲・入出力**: 入力は候補 ID・既存 ID・除外候補、復旧時は旧 ID・未使用先・参照元。出力は個票と参照の更新および派生ビュー。通常の業務内容の採否は対象外。

```mermaid
flowchart LR
  subgraph H[人間]
    P[登録管理 PM / 技術確認 ARC]
  end
  subgraph C[SpecDojo CLI内部]
    A[候補採番 / ID照合]
    V[検証 / 衝突検出]
    R[renumber dry-run / 対象検証]
    U[個票と参照を一括更新]
  end
  subgraph G[Gitとファイル]
    F[(個票 / doc IDとfilename)]
    L[(参照 / targets / 実行記録)]
    B[(派生ビュー / 復旧commit)]
  end
  A -->|未使用ID| F
  F --> V
  V -->|衝突した旧ID| R
  P -->|旧IDと未使用先を確認| R
  L -->|更新対象| R
  R -->|全件検証成功| U
  U --> F
  U --> L
  U -->|再生成と確認| B
```

- **永続化点・再実行**: 個票 frontmatter とファイル名が正本、index は派生物。復旧 commit を完了境界とする。候補の再抽選と、既存個票の renumber を混同しない。
- **失敗・再開**: 未使用先・参照元・変更範囲の検証不合格なら書き込みを始めない。一括更新の途中失敗を部分成功と扱わず、個票・イベント・参照を始める前の状態へ戻し、原因を除いて同じ操作をやり直す。戻せないファイルが示されたときと、プロセスの強制終了で差分が残ったときは、ARC が照合して戻してから再開する。
- **受入 AC-03**: BA／PM が dry-run の対象と更新後の個票 ID・参照を照合できる。衝突が残れば派生生成・統合を成功扱いせず、生成 index の手修正で解消しない。

### 3.4. scf-004: agent worker poolの並列実行

- **目的・起動**: `exec run --auto` の並列実行要求で、Ready と member の実行条件を満たす task を投入する。
- **範囲・入出力**: 入力は Ready・依存・member・並列制約、出力は claim・実行結果・直列統合・再計算済み候補。worktree 内部は scf-002、利用制限は scf-005 に分ける。

```mermaid
flowchart LR
  subgraph G[計画と実行ファイル]
    R[(Ready / project IDとtask ID)]
    E[(claimと終了event / actor)]
  end
  subgraph C[SpecDojo CLI内部]
    S[member選択 / 全体枠とprovider枠]
    L[lock内再読込とclaim]
    I[直列統合 / 依存refresh]
    Q[停止範囲判定]
  end
  subgraph X[外部agentプロセス群]
    A[worker / task IDとmember]
  end
  R --> S
  S --> L
  L --> E
  L -.->|空き枠だけ起動| A
  A -.->|終了結果| I
  I --> E
  I --> Q
  Q -->|継続可能なら再選択| R
```

- **永続化点・再実行**: claim／終了 event、result、evidence、統合 commit。lock 内で最新状態を再読込し、重複 claim と provider 上限超過を防ぐ。
- **変更範囲の排他**: register の並列・合流実行と schedule の自動選択は、worktree 作成前に範囲の照合と予約を原子的に行い、重なる項目は先行項目の統合後に準備する。agent 終了だけでは予約を解放せず、未統合の失敗では後続を停止する。範囲の推定・取り消し・回収・待機記録の規則は [[specdojo:exec-operation-guide|exec運用ガイド]] の「変更範囲が重なる項目の順番待ち」を正本とする。
- **grade 境界**: review 前の評価結果は主の作業ツリーで確定して plan／checkpoint へ含める。grade は project 単位に直列化し、`grade run --isolate-pipeline-state` で再試行状態を run 内に分離する。型の review に加わる完了条件と対象範囲は [[specdojo:review-guide|レビューガイド]]、パス・構造は設計索引の Grade 正本へ委ねる。
- **失敗・再開**: runner が該当 task の block と理由を記録し、依存を再計算する。独立 task は継続できるが、クリティカルパス上の実行・利用制限・統合失敗では新規投入を止め、実行中 task の終了を待つ。PM が再計画し、OPS が保持環境を確認する。
- **受入 AC-04**: PM／DEV が重複 claim の拒否、枠内実行、統合の直列化、終了後の依存再計算を確認できる。変更範囲が重なる項目は先行項目の統合まで準備を待ち、agent 終了だけで予約を解放しない。未統合の失敗では後続を停止し、停止条件では新規投入が増えない。

### 3.5. scf-005: provider利用制限からの延期再開

- **目的・起動**: agent CLI が利用制限・一時障害を返したとき、有限の retry と延期・人間判断へ接続する。
- **範囲・入出力**: 入力は provider signal・attempt・候補、出力は正規化 kind・保持記録・再開根拠・結果。quota の購入や権限変更は対象外。

```mermaid
flowchart LR
  subgraph X[外部agentとprovider]
    A[agent CLI / provider signal]
  end
  subgraph C[SpecDojo CLI内部]
    N[正規化 / attemptとprovider]
    R[上限付きretry / fallback]
    U[時刻到来 / lockと最新block照合]
  end
  subgraph G[実行ファイルとGit]
    B[(block / resume_atとsource / worktree)]
  end
  subgraph H[人間]
    O[一次対応 OPS / 設計確認 ARC / 計画 PM]
  end
  A -.->|終了とsignal| N
  N -->|予算内| R
  R -.->|再試行| A
  N -->|延期| B
  B -.->|due通知| U
  U -.->|排他的に継続| A
  N -->|quotaまたは時刻根拠なし| O
```

- **永続化点・再実行**: signal、kind、attempt、`resume_at` と source、block／unblock event、保持 worktree。raw signal は非公開とし、調査用原本と公開要約を分ける。reset、retry-after、明示 cooldown 以外から時刻を推定しない。
- **失敗・再開**: retry 枯渇で runner が block を記録する。quota exhausted・再開時刻不明は自動再開しない。最新 event が対象 block のままで、一つの再開処理が確保した場合だけ保持環境で継続する。再制限は新しい block 情報へ接続する。
- **受入 AC-05**: OPS／DEV が停止理由と次の手を確認でき、時刻不明・quota では待機を自動解除しない。同一 block の二重再開がなく、同じ worktree と試行へ戻る。

## 4. 観測性と運用連携

### 4.1. 検知と責任

全フローの設計上の必須記録は `flow_id`、対象 ID、actor、timestamp、result。_TODO_: `flow_id` の保存先・実装適合と既存 ID による代替の可否は CF-U05 で判断する。分散 trace の採用も未確認のため、以下のキーで照合し、外部への trace 伝搬は仮定しない。

| Flow ID | 相関キーと追跡範囲                                     | 検知条件（設計要求）                               | 実装動作と人間の対応・照会先                                              |
| ------- | ------------------------------------------------------ | -------------------------------------------------- | ------------------------------------------------------------------------- |
| scf-001 | 判断 ID → PR番号 → head／merge SHA → 個票              | 承認・検証・証跡の不足を一件でも検出               | merge前は停止、merge後は証跡補完。PM が差分を整理し PO へ判断依頼         |
| scf-002 | project／task ID → branch／base SHA → merge SHA／event | 検証不合格・未統合差分・競合を一件でも検出         | runner が保持。OPS がパスと停止段階を確認し ARC へ競合解消方針を照会      |
| scf-003 | old／new ID → 個票パス → 更新参照 → 復旧commit         | 重複・命名不整合・部分更新・参照切れを一件でも検出 | 検証・生成を停止。PM が対象を確定し ARC へ復旧を依頼                      |
| scf-004 | project／task ID → member／provider／slot → 統合順     | 重複claim・枠超過・統合失敗を一件でも検出          | runner が当該 task を停止、停止範囲を判定。OPS → ARC、PM が後続投入を調整 |
| scf-005 | task ID → provider／attempt → block → 再開結果         | retry 枯渇・quota・時刻不明・重複再開を検出        | runner が block。OPS → ARC へ再開根拠を照会し PM が待機・代替の影響を管理 |

上表はイベントへの介入条件であり、時間・滞留数による監視は CF-U05 へ委ねる。

### 4.2. 管理記録への引渡し

OPS／ARC は対象 ID・停止段階・保持情報・影響・再開条件を PM へ渡す。起票・承認・記録の共通運用は [[specdojo:document-metadata-standard|ドキュメントメタ情報標準]]、記録先は [[prj-0001:pjr-index|登録簿]] と [[prj-0001:pm-decision-log|決定ログ]] を参照する。本書固有の影響・担当・判断時期は「未決事項と後続作業」にまとめる。

## 5. 関連ドキュメント導線（SDI/テスト/運用/DEC）

SDI はシステム設計索引、DEC は決定記録を指す。パスの基準は [[sysd-index|設計索引]] と同じく、`.specdojo/exec-defaults.yaml` はプロジェクトのリポジトリ、`src/`・schema・テストは CLI のリポジトリとする。

### 5.1. 正本と変更影響

設計索引が指定する正本への入口を、フロー別に示す。業務の流れとの対応は、scf-002・004・005 が [[cdfd-exec-cycle|実行サイクル]] の `P-07-01`〜`P-07-04` と `E-07-02`・`E-07-04`〜`E-07-06`、scf-003 が [[cdfd-register|register 系]] の `P-02-01` と `E-02-01` である。scf-001 の main 昇格と scf-003 の再採番は CDFD が扱わず、本書と下表の正本だけで定める。CDFD の領域・例外の境界を変えたら、この対応を照合し直す。

| Flow ID | 実装・設定の確認入口                                                                                                                                         | 変更時に追従する契約・生成物・互換性                                                                                                                              | 運用・判断への導線                                            |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| scf-001 | [[specdojo:git-branching-standard\|Gitブランチ標準]]、hosting の保護設定（CF-U02）                                                                           | [[specdojo:command-reference\|コマンド参照]]、個票承認節、PR review条件。旧承認を使った昇格可否を確認                                                             | [[specdojo:register-operation-guide\|登録簿運用]]、CF-U02／05 |
| scf-002 | `src/exec/worktree.ts`、`src/exec/worktree-ops-commit.ts`、`src/exec/worktree-ops-merge.ts`                                                                  | `docs/specdojo/schemas/v1/exec-evidence.schema.yaml`、result／event、[[clis-exec-commands\|exec CLI仕様]]。保持環境を既存試行として再利用できること               | [[specdojo:exec-worktree-guide\|worktree運用]]、CF-U04／05    |
| scf-003 | `src/register/register.ts`、`src/register/renumber.ts`                                                                                                       | 個票 ID・ファイル名、wikilink、`targets`、plan／result、登録簿派生ビュー。旧IDの参照残存を確認                                                                    | [[specdojo:register-operation-guide\|登録簿運用]]、CF-U04／05 |
| scf-004 | `src/exec/run/run.ts`、`src/exec/run/lock.ts`、`src/exec/run/change-scope.ts`、`src/exec/events.ts`、`src/exec/slot-lock.ts`、`.specdojo/exec-defaults.yaml` | `docs/specdojo/schemas/v1/pipeline-state.schema.yaml`、実行状態・Ready、grade結果と分離試行状態、exec CLI。範囲予約・claim・枠の排他と既存eventからの再計算を確認 | [[specdojo:exec-operation-guide\|実行運用]]、CF-U03／04／05   |
| scf-005 | `src/exec/limit.ts`、`.specdojo/exec-defaults.yaml`、[[sysd-agent-settings\|agent共通設計]]                                                                  | `docs/specdojo/schemas/v1/exec-evidence.schema.yaml`、block／unblock記録、[[ifx-cmd-ai-provider-cli\|外部CLI契約]]。時刻根拠欠落時の旧記録も自動再開しないこと    | [[specdojo:exec-operation-guide\|実行運用]]、CF-U03／05       |

枠・retry の値は設定を正とし、次の入口で確認する。

- run 内の枠は `exec run --parallel`（[[specdojo:command-reference-exec|execコマンド参照]]）、最初と `--join` を合計した run 数は `run.max_concurrent_runs`（[[specdojo:exec-config-guide|exec設定ガイド]] の「run 全体の設定」）。
- プロジェクトの `.specdojo/exec-defaults.yaml` では、provider 枠は `providers.<provider>.max_concurrency`（実装 `src/exec/agent-config.ts`）、retry は `rate_limit_policy.on_critical.retry`（`src/exec/run/agent.ts` の `runWithRetry`）、時刻なしの再開は `rate_limit_policy.cooldown_seconds`（`src/exec/limit.ts`）。retry 回数は初回を含み、provider 別の指定が全体の既定を置き換える。

### 5.2. 検証への引渡し

コマンドは CLI のリポジトリルートで実行する。終了コード0と期待結果の両方で pass、ケース欠落・重複処理・保持消失・先行完了は fail とする。_TODO_: 内部／外部の区分と `cbt-contracts` の契約 ID との照合は CF-U04。

| 検証ID / フロー / 受入条件 | 契約区分                | 実在する確認先・実行方法                                                                                                                                                            | 対象条件と期待結果                                                                                                                           | 確認状況・不足の解消先                                                                                                    |
| -------------------------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| V-01 / scf-001 / AC-01     | 外部 hosting            | PR review／保護設定を人間が確認                                                                                                                                                     | 承認なし・古いSHAでは昇格不可。最新SHAの独立承認と検査後にmergeし、個票から証跡を辿れる                                                      | 実効性・結果未確認：CF-U02                                                                                                |
| V-02 / scf-002 / AC-02     | 内部保存・統合          | `npm run test:integration -- tests/src/exec/worktree.integration.test.ts tests/src/exec/worktree-ops.integration.test.ts register-resume-merge-conflict`                            | 正常統合後だけcomplete。検証不合格・競合時は保持し、競合解消後のresumeで同じ試行を継続                                                       | 既存2suiteは所在のみ確認、追加テスト ID は採点記録による。網羅性・結果未確認：CF-U04                                      |
| V-03 / scf-003 / AC-03     | 内部個票・参照          | `npm run test:unit -- tests/src/register/register.test.ts tests/src/register/renumber-rollback.test.ts`                                                                             | 衝突・使用済み再採番先を拒否。dry-runは無変更、成功は一貫更新、途中失敗は部分適用なし                                                        | 所在のみ確認。網羅性・結果未確認：CF-U04                                                                                  |
| V-04 / scf-004 / AC-04     | 内部排他・統合          | `npm run test:unit -- tests/src/exec/run/worker-pool.test.ts tests/src/exec/run/lock.test.ts tests/src/exec/slot-lock.test.ts`、`npm run test:integration -- concurrent-claims`     | 競合claim・枠境界・統合失敗で重複・枠超過なし、直列統合と依存再計算。範囲重複は統合まで待機し、agent終了で予約解放せず、未統合失敗で後続停止 | 既存suiteは所在のみ確認、追加 ID は採点記録による。範囲予約のテスト所在・全体の網羅性・結果未確認：CF-U04、適用値：CF-U03 |
| V-05 / scf-005 / AC-05     | 外部 provider／内部再開 | `npm run test:unit -- tests/src/exec/limit.test.ts tests/src/exec/run/pinned-rate-limit.test.ts tests/src/exec/run/resume.test.ts`、`npm run test:integration -- concurrent-claims` | 予算内外・時刻有無・quota・同時再開で有限retry、根拠付き延期、単一再開・保持継続                                                             | 所在・網羅性・結果の区別は V-04 と同じ。外部CLIとの実照合も未確認：CF-U04、適用値：CF-U03                                 |

### 5.3. 未決事項と後続作業

CF-U は本書内の追跡 ID で、CF-U02〜04 は留保とする。既存の受入条件と証跡の対応表は [[prj-0001:pjr-y2x4-sysd-critical-flows-conformance|PJR-Y2X4]]（完了済み）にある。残る未充足事項は下表で管理し、対応を始めるときに PM が新しい項目を起票する。

| ID / 対象             | 未充足事項・依存とScheduleへの影響                                                                                                                                                                      | 受入や運用への影響・当面の扱い                             | 担当 Role code・作業単位・依存順                                                                 | 完了条件・判断時期・登録先                                                                                                    |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| CF-U02 / scf-001      | hosting の保護・承認・証跡転記の実効性未確認                                                                                                                                                            | 昇格受入を保留                                             | PM が証跡整理 → PO が V-01 を確認                                                                | 昇格前に最新SHA・職務分離・検査・個票証跡を照合                                                                               |
| CF-U03 / scf-004／005 | 枠・retry の適用値の妥当性と claim 排他の境界が未確認                                                                                                                                                   | 並列・自動再開の受入を保留                                 | OPS が有効値を整理、ARC が境界確認 → PM が検証依存を計画                                         | 自動運転前に有効値と手順をそろえ運用条件を判断。変更は change-request                                                         |
| CF-U04 / scf-002〜005 | 検証不足は V-02〜05。原子的更新・grade分離、契約一覧との対応も未確認                                                                                                                                    | 検証を受入に先行させ、AC-02〜05の受入判断を留保            | PM が依存計画 → 検証証跡 → ARC／PO が受入判断。適用値の検証は CF-U03 の整理後                    | 受入前にACとgrade分離の証跡を対応付け、ARC／PO が充足を判断                                                                   |
| CF-U05 / 全フロー     | 閾値・通知・応答期限、`flow_id` の保存先・既存IDとの対応が未確定。`opd-index` は draft で主要項目が未決（`docs/ja/product/090-operations/opd-index.md`）。`opr-incident-response`／`opr-index` は未作成 | 運用方針・手順の整備まで留保。無通知で運用可能とは扱わない | OPS／ARC が復旧・再開条件と記録方式を整理 → PM が影響整理 → PO が採否判断。受入証跡は CF-U02〜04 | 運用開始前に実在OPRへ接続、または代替と限界を人間が承認。risk は [[prj-0001:pm-risk-register\|リスク登録簿]]、採否は decision |
