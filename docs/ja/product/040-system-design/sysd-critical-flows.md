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

順序、排他、再実行、監査、人間承認を誤ると成果物・task 状態・参照整合性を損なう5フローを扱う。判断と復旧を引き継げるよう、境界・永続化点・失敗時保持・再開条件を共有する。通常の単一 task の操作説明と provider 固有の設定値は対象外とする。

掲載は最大5件とする。新しい候補は一覧の事故論点と業務影響で既存のフローと比べ、同じ事故を防ぐものは統合し、損失がより重いものは置き換え、それ以外は対象外とする。

実装・設定・schema・構文の正本は [[sysd-index|システム設計索引]] から辿る。本書の図と受入条件は設計要求であり、実装適合や運用開始の承認済み証跡ではない。

PR の actor、raw provider signal、作業パス、実行証跡には個人情報・非公開情報が混入し得るため、公開版へ転記しない。

状態・権限は [[stsd-task-execution|タスク実行状態遷移仕様]] を正本とする。Ready は実行候補、resume は保持した試行の継続、本書の「完了」と complete は [[cdfd-exec-cycle|実行サイクル]] の作業完了（`P-07-04`）を指す。人間による成果物の成熟度・完了確定とは区別する。

## 2. 重要フロー一覧（最大5件）

| Flow ID | フロー名                        | 事故論点                      | 利用者・運用者（Role code）                                            | 放置時の業務影響                                     | 期待効果・通常処理より優先する理由                                       |
| ------- | ------------------------------- | ----------------------------- | ---------------------------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------ |
| scf-001 | PRによる留保事項承認とmain昇格  | 職務分離・監査・誤昇格        | 作成者 DEV、承認者 PO（単独運用の main 昇格は本人の確認）、進行管理 PM | 未承認の判断が共有され、利用側が誤った前提で着手する | 最新差分と人間承認を対応付ける。通常 commit より共有範囲が広い           |
| scf-002 | task worktreeの分離・統合・保持 | 変更競合・部分統合・変更消失  | 実行管理 PM、設計確認 ARC、復旧 OPS                                    | 完了表示と成果物が食い違い、引継ぎや再作業が増える   | 統合後の完了と失敗時保持を保証する。通常編集と異なり複数の保存境界を持つ |
| scf-003 | register ID採番と衝突復旧       | 一意性・参照整合性・再実行    | 登録利用者 BA、登録管理 PM、復旧 ARC                                   | 別の判断・作業へ誤接続し、履歴を追えなくなる         | 個票と参照を一貫して復旧する。単票編集より影響範囲が広い                 |
| scf-004 | agent worker poolの並列実行     | 排他・順序・重複claim         | 実行管理 PM、開発 DEV、運用 OPS                                        | 重複作業や依存順違反で参加者負荷と利用費用が増える   | 枠内の実行と直列統合を分ける。単発実行にはない競合がある                 |
| scf-005 | provider利用制限からの延期再開  | 外部障害・重複再開・無限retry | 実行利用者 DEV、運用 OPS、計画 PM                                      | 無駄な再試行と停止の見落としで費用・待機負荷が増える | 根拠のある時刻と排他条件で再開する。通常失敗と異なり外部制限が継続する   |

## 3. フロー詳細（IDごと）

図中の実線は同期の要求・結果確認、破線は非同期の実行・通知・後続照合を示す。subgraph は人間、外部サービス、CLI 内部、Git／ファイル保存の境界である。外部メッセージブローカーや常駐 API は置かない。

### 3.1. scf-001: PRによる留保事項承認とmain昇格

- **目的・起動**: 留保事項または project 昇格の候補差分がそろったとき、作成者と承認者を分離して共有する。
- **範囲・入出力**: 入力は対象判断 ID・head SHA・検証結果、出力は承認 review（単独運用の例外では本人の確認）・merge SHA・個票の証跡。通常の agent commit は対象外。
- **単独運用の例外**: 作成者と独立した承認者がいない間の `main` への昇格に限り、作成者以外の承認を本人の確認で代えられる。条件の正本は [[specdojo:git-branching-standard|Gitブランチ標準]] の「単独運用でのmainへの昇格」とし、留保事項の承認には使わない。

```mermaid
flowchart LR
  subgraph H[人間]
    A[作成者 DEV]
    P[最終承認 PO]
    S[単独運用で昇格する本人]
  end
  subgraph X[外部 Git hosting]
    R[PR番号 / head SHA]
    B[保護条件 / 必須の検査 / required review]
  end
  subgraph G[Gitと登録簿]
    M[(main / merge SHA)]
    D[(判断ID / PR証跡)]
  end
  A -->|差分提出| R
  R -.->|レビュー依頼| P
  P -->|最新SHAの承認| B
  R -.->|単独運用のmain昇格だけ| S
  S -->|承認に代わる本人の確認と日付| B
  R --> B
  B -->|検査成功後merge| M
  M -.->|PR番号とSHAを転記| D
```

- **永続化点・再実行**: review または本人の確認、merge commit、個票の承認節。新規 commit で旧承認を無効化し（本人の確認もやり直す）、同じ PR URL／SHA の証跡を重複登録しない設計とする。
- **失敗・再開**: reviewer、検証、comment 解決が不足すれば merge しない。単独運用の例外でも、必須の検査が不合格か、変更範囲・検証結果・未解決事項についての本人の確認の記録がなければ merge せず、agent の確認では代えない。独立した承認者が加わったら、次の昇格から作成者以外の承認を必須に戻す。merge 後の証跡不足は統合済み状態を保持し、PM が転記を補う。誤 merge は履歴削除でなく是正差分を人間が確認する。
- **受入 AC-01**: PO が最新 head SHA と作成者以外の承認者を確認でき、承認不足なら昇格できない。単独運用の例外では、必須の検査が合格し、最新 head SHA に対する「本人の確認」が日付とともに PR に残るまで昇格せず、独立した承認者がいるときは例外を使えない。PM が merge SHA から対象個票へ戻れる。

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
- **受入 AC-02**: 各 task の owner ロール（[[cdfd-overview|全体概要]] の P-07）が成功時に成果物・result・merge SHA を確認できる。失敗時は complete がなく、OPS が保持パスと停止段階を特定できる。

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
- **失敗・再開**: 未使用先・参照元・変更範囲の検証不合格なら書き込みを始めない。一括更新の途中失敗を部分成功と扱わず、個票・event・参照を始める前の状態へ戻し、原因を除いて同じ操作をやり直す。戻せないファイルが示されたときと、プロセスの強制終了で差分が残ったときは、ARC が照合して戻してから再開する。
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
- **変更範囲の排他**: register の並列・合流実行と schedule の自動選択は、worktree 作成前に範囲の照合と予約を原子的に行い、予約は先行項目の統合で解放する。規則は [[specdojo:exec-operation-guide|exec運用ガイド]] の「変更範囲が重なる項目の順番待ち」を正本とする。
- **grade 境界**: review 前の評価結果は主の作業ツリーで確定して plan／checkpoint へ含める。grade は project 単位に直列化し、`grade run --isolate-pipeline-state` で再試行状態を run 内に分離する。型の review に加わる完了条件と対象範囲は [[specdojo:review-guide|レビューガイド]]、パス・構造は設計索引の Grade 正本へ委ねる。
- **失敗・再開**: runner が該当 task の block と理由を記録し、依存を再計算する。独立 task は継続できるが、クリティカルパス上の実行・利用制限・統合失敗では新規投入を止め、実行中 task の終了を待つ。PM が再計画し、OPS が保持環境を確認する。
- **block を記録できない終了**: claim の後に runner が強制終了すると、`doing` の claim と worktree が残る。OPS は走っている run がないことを確かめ、[[opr-incident-response|障害対応手順]] の「block 解除と再開」で同じ試行を続ける。途中の成果を使えなければ「試行の破棄と引き取り」に従い claim を解放する。
- **受入 AC-04**: PM／DEV が重複 claim の拒否、枠内実行、統合の直列化、終了後の依存再計算を確認できる。変更範囲が重なる項目は「変更範囲の排他」のとおり待つ。未統合の失敗では後続を停止し、停止条件では新規投入が増えない。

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
  N -->|再開時刻ありで延期 / quotaを含む| B
  B -.->|due通知| U
  U -.->|排他的に継続| A
  N -->|時刻根拠なし / quotaを含む| O
```

- **永続化点・再実行**: signal、kind、attempt、`resume_at` と source、block／unblock event、保持 worktree。raw signal は非公開とし、調査用原本と公開要約を分ける。reset、retry-after、明示 cooldown 以外から時刻を推定せず、quota には cooldown を使わない。
- **失敗・再開**: retry 枯渇で runner が block を記録する。provider が再開時刻を示せば quota exhausted でも時刻の後に自動で再開し（[[prj-0001:pjr-q4kd-full-docs-open-decisions|PJR-Q4KD]]）、再開時刻が不明なら自動再開しない。最新 event が対象 block のままで、一つの再開処理が確保した場合だけ保持環境で継続する。再制限は新しい block 情報へ接続する。再開を確保した直後に終了した task は `doing` となり延期再開の対象から外れるため、scf-004 の「block を記録できない終了」と同じに扱う。
- **受入 AC-05**: OPS／DEV が停止理由と次の手を確認でき、再開時刻が不明なら quota を含めて待機を自動解除しない。再開時刻のある quota は時刻の後に再開する。同一 block の二重再開がなく、同じ worktree と試行へ戻る。

## 4. 観測性と運用連携

### 4.1. 検知と責任

全フローの設計上の必須記録は `flow_id`、対象 ID、actor、timestamp、result。_TODO_: `flow_id` の保存先・実装適合と既存 ID による代替の可否は CF-U05 で判断する。分散 trace の採用も未確認のため、以下のキーで照合し、外部への trace 伝搬は仮定しない。

| Flow ID | 相関キーと追跡範囲                                     | 検知条件（設計要求）                         | 実装動作と人間の対応・照会先                  |
| ------- | ------------------------------------------------------ | -------------------------------------------- | --------------------------------------------- |
| scf-001 | 判断 ID → PR番号 → head／merge SHA → 個票              | 承認（例外では本人の確認）・検証・証跡の不足 | merge前は停止、後は証跡補完。PM → PO          |
| scf-002 | project／task ID → branch／base SHA → merge SHA／event | 検証不合格・未統合差分・競合                 | runner が保持。OPS → ARC                      |
| scf-003 | old／new ID → 個票パス → 更新参照 → 復旧commit         | 重複・部分更新・参照切れ                     | 検証・生成を停止。PM → ARC                    |
| scf-004 | project／task ID → member／provider／slot → 統合順     | 重複claim・枠超過・統合失敗                  | runner が停止範囲を判定。OPS → ARC、後続は PM |
| scf-005 | task ID → provider／attempt → block → 再開結果         | retry 枯渇・時刻不明（quota を含む）         | runner が block。OPS → ARC、待機の影響は PM   |

一件でも検知したら介入する。時間・滞留数による監視は CF-U05 へ委ねる。

### 4.2. 管理記録への引渡し

OPS／ARC は対象 ID・停止段階・保持情報・影響・再開条件を PM へ渡す。記録先は [[prj-0001:pjr-index|登録簿]] とし、risk は [[prj-0001:pm-risk-register|リスク登録簿]]、decision は [[prj-0001:pm-decision-log|決定ログ]] で一覧する。

| 条件・対象                                                                   | 記録種別                    | 担当の対応方針                               | 報告・判断先                                               |
| ---------------------------------------------------------------------------- | --------------------------- | -------------------------------------------- | ---------------------------------------------------------- |
| 承認・検証・証跡の不足（scf-001）                                            | issue                       | PM が昇格を止め、merge 後なら証跡を補う      | PO が昇格の可否を判断                                      |
| 検証不合格・未統合差分・競合（scf-002）、重複・部分更新・参照切れ（scf-003） | issue                       | OPS／PM が保持情報を示し、ARC が復旧案を出す | PM が再計画                                                |
| 重複claim・枠超過・統合失敗（scf-004）                                       | issue                       | OPS が停止範囲を示し、ARC が原因を確かめる   | PM が後続を再計画                                          |
| retry 枯渇・時刻不明（quota を含む。scf-005）                                | issue（障害として扱うもの） | OPS が待機の影響と再開条件を示す             | PM。引き上げ条件は [[opr-incident-response\|障害対応手順]] |
| 受入前の証跡・検証の不足（CF-U02／04）                                       | issue                       | PM が検証作業を計画する                      | PO が受入を判断                                            |
| 応答期限・記録方式の未整備（CF-U05）                                         | risk                        | OPS／ARC が代替と限界を示す                  | PO が採否を判断                                            |
| 適用値・再開条件の変更（CF-U03）                                             | change-request              | OPS／ARC が値と検証への影響を示す            | PO が採否を判断                                            |
| 受入・運用の採否の結論（全フロー）                                           | decision                    | PM が結論・根拠・対象差分を残す              | PO が判断                                                  |

## 5. 関連ドキュメント導線（SDI/テスト/運用/DEC）

SDI はシステム設計索引、DEC は決定記録を指す。パスの基準は [[sysd-index|設計索引]] と同じく、`.specdojo/exec-defaults.yaml` はプロジェクトのリポジトリ、`src/`・schema・テストは CLI のリポジトリとする。

### 5.1. 正本と変更影響

業務の流れとの対応は、scf-002・004・005 が [[cdfd-exec-cycle|実行サイクル]] の `P-07-01`〜`P-07-04` と `E-07-02`・`E-07-04`〜`E-07-06`、scf-003 が [[cdfd-register|register 系]] の `P-02-01` と `E-02-01` である。scf-001 の main 昇格と scf-003 の再採番は CDFD が扱わず、本書と下表の正本で定める。CDFD の境界を変えたら照合し直す。

| Flow ID | 実装・設定の確認入口                                                                                                                                         | 変更時に追従する契約・生成物・互換性                                                                                                                              | 運用・判断への導線                                                                      |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| scf-001 | [[specdojo:git-branching-standard\|Gitブランチ標準]]、hosting の保護設定（CF-U02）                                                                           | [[specdojo:command-reference\|コマンド参照]]、個票承認節、PR review条件。旧承認を使った昇格可否を確認                                                             | [[specdojo:register-operation-guide\|登録簿運用]]                                       |
| scf-002 | `src/exec/worktree.ts`、`src/exec/worktree-ops-commit.ts`、`src/exec/worktree-ops-merge.ts`                                                                  | `docs/specdojo/schemas/v1/exec-evidence.schema.yaml`、result／event、[[clis-exec-commands\|exec CLI仕様]]。保持環境を既存試行として再利用できること               | [[specdojo:exec-worktree-guide\|worktree運用]]、[[opr-incident-response\|障害対応手順]] |
| scf-003 | `src/register/register.ts`、`src/register/renumber.ts`                                                                                                       | 個票 ID・ファイル名、wikilink、`targets`、plan／result、登録簿派生ビュー。旧IDの参照残存を確認                                                                    | [[specdojo:register-operation-guide\|登録簿運用]]                                       |
| scf-004 | `src/exec/run/run.ts`、`src/exec/run/lock.ts`、`src/exec/run/change-scope.ts`、`src/exec/events.ts`、`src/exec/slot-lock.ts`、`.specdojo/exec-defaults.yaml` | `docs/specdojo/schemas/v1/pipeline-state.schema.yaml`、実行状態・Ready、grade結果と分離試行状態、exec CLI。範囲予約・claim・枠の排他と既存eventからの再計算を確認 | [[specdojo:exec-operation-guide\|実行運用]]、[[opr-incident-response\|障害対応手順]]    |
| scf-005 | `src/exec/limit.ts`、`.specdojo/exec-defaults.yaml`、[[sysd-agent-settings\|agent共通設計]]                                                                  | `docs/specdojo/schemas/v1/exec-evidence.schema.yaml`、block／unblock記録、[[ifx-cmd-ai-provider-cli\|外部CLI契約]]。時刻根拠欠落時の旧記録も自動再開しないこと    | [[specdojo:exec-operation-guide\|実行運用]]、[[opr-incident-response\|障害対応手順]]    |

枠・retry の値は `.specdojo/exec-defaults.yaml` と `exec run --parallel` の指定を正とし、意味は [[specdojo:exec-config-guide|exec設定ガイド]] に従う。

### 5.2. 検証への引渡し

終了コード0と期待結果の両方で pass、ケース欠落・重複処理・保持消失・先行完了は fail とする。テストは所在だけ確認した（網羅性・結果未確認：CF-U04）。

表の「一覧」は、契約の列に挙げた行が [[cbt-contracts|契約一覧]] の「テストの置き場」に示すテストを指す。CLI のリポジトリルートで、`*.integration.test.ts` は `npm run test:integration --`、ほかの `*.test.ts` は `npm run test:unit --` に、`tests/src/` からの相対パスを渡して流す。

| 検証ID / フロー / 受入条件 | 契約（区分）                                                                                                                          | 実行方法                                                                                                                                                                                  | 対象条件と期待結果                                                                                                                                    |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| V-01 / scf-001 / AC-01     | 該当行なし（外部 hosting）                                                                                                            | [[specdojo:branch-workflow-guide\|ブランチワークフローガイド]] の「CODEOWNERS と branch protection を設定する」にある設定後の確認を人間が行い、merge SHA から個票を引く。結果は個票に残す | 承認なし・古いSHAでは昇格できない。単独運用の例外では、本人の確認の記録か必須の検査の合格が欠ければ昇格しない。AC-01 を満たす（実効性未確認：CF-U02） |
| V-02 / scf-002 / AC-02     | 統合の成功と完了の記録、統合の失敗の扱い（自分）                                                                                      | 一覧と `exec/worktree.integration.test.ts`、`exec/worktree-ops.integration.test.ts`、`exec/register-resume-merge-conflict.integration.test.ts`                                            | AC-02 を満たし、競合解消後のresumeで同じ試行を継続                                                                                                    |
| V-03 / scf-003 / AC-03     | 該当行なし（内部の個票・参照）                                                                                                        | `register/register.test.ts`、`register/renumber-rollback.test.ts`                                                                                                                         | 衝突・使用済み再採番先を拒否。dry-runは無変更、成功は一貫更新、途中失敗は部分適用なし                                                                 |
| V-04 / scf-004 / AC-04     | 同じ対象の着手、実行の合流、変更範囲の予約、範囲が不明な対象・残った予約の扱い、枠の上限での繰り延べ、provider ごとの同時起動（自分） | 一覧と `exec/run/worker-pool.test.ts`、`exec/slot-lock.test.ts`                                                                                                                           | 競合claim・枠境界・範囲重複・統合失敗で AC-04 を満たす（適用値：CF-U03）                                                                              |
| V-05 / scf-005 / AC-05     | 利用制限・接続障害の扱い（自分）、provider の失敗の見分け（相手、リリースの個票）                                                     | 一覧と `exec/limit.test.ts`、`exec/run/resume.test.ts`、`exec/concurrent-claims.integration.test.ts`                                                                                      | retry が有限で、再開時刻のある quota は時刻の後に再開し、ない quota は自動再開しない。外部CLIとの実照合は未確認                                       |

### 5.3. 未決事項と後続作業

CF-U は本書内の追跡 ID で、いずれも解消まで留保とする。CF-U02〜04 の受入条件と証跡の対応表は [[prj-0001:pjr-y2x4-sysd-critical-flows-conformance|PJR-Y2X4]]（完了済み）にある。対応を始めるときに PM が新しい項目を起票し、種別と登録先は「管理記録への引渡し」に従う。

| ID / 対象             | 未充足事項・依存とScheduleへの影響                                                                                                                                                                                | 受入や運用への影響・当面の扱い                                                                           | 担当 Role code・作業単位・依存順                                                                 | 完了条件・判断時期                                           |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------ |
| CF-U02 / scf-001      | hosting の保護・承認・証跡転記の実効性未確認                                                                                                                                                                      | 昇格受入を保留                                                                                           | PM が証跡整理 → PO が V-01 を確認                                                                | 昇格前に判断                                                 |
| CF-U03 / scf-004／005 | 枠・retry の適用値の妥当性と claim 排他の境界が未確認                                                                                                                                                             | 並列・自動再開の受入を保留                                                                               | OPS が有効値を整理、ARC が境界確認 → PM が検証依存を計画                                         | 自動運転前に有効値と手順をそろえ運用条件を判断               |
| CF-U04 / scf-002〜005 | V-02〜05 の網羅性・結果、原子的更新・grade分離が未確認                                                                                                                                                            | AC-02〜05の受入判断を留保                                                                                | PM が依存計画 → 検証証跡 → ARC／PO が受入判断。適用値の検証は CF-U03 の整理後                    | 受入前にACとgrade分離の証跡を対応付ける                      |
| CF-U05 / 全フロー     | 閾値・P2 の応答期限、`flow_id` の保存先・既存IDとの対応が未確定。[[opd-index\|運用方針]]・[[opr-index\|運用手順]]・[[opr-incident-response\|障害対応手順]] は draft で `PO` への連絡手段・P2 の応答期限などが未決 | 通知は送らず、作業する日の始めの確認で代える（[[prj-0001:pjr-q4kd-full-docs-open-decisions\|PJR-Q4KD]]） | OPS／ARC が復旧・再開条件と記録方式を整理 → PM が影響整理 → PO が採否判断。受入証跡は CF-U02〜04 | 運用開始前に P2 の応答期限を決めるか、代替と限界を人間が承認 |
