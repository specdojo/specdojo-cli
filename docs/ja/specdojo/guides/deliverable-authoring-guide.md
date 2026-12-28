---
specdojo:
  id: specdojo:deliverable-authoring-guide
  type: guide
  status: draft
---

# 成果物・型の作成ガイド

Deliverable and Kata Authoring Guide

プロジェクト登録簿（register）の `todo` 個票に進め方（`approach`）と対象（`targets`）を指定し、成果物や kata（型: rulebook / recipe / sample / template）を agent に作成・修正させる手順を説明します。個票を起票する前に、`approach` と対象の書き方や、段階の分け方を決めるときに読みます。

**対象読者**

- 登録簿の `todo` を起票し、成果物や kata の作成・修正を agent に任せる開発者、運用者

**この文書で分かること**

- register 経路を使う理由、個票への `approach` と `targets` の指定、組み合わせの検証、起票から close までの手順、文脈を渡して段階的に作成する流れ

**次に読む文書**

- `approach` の選び方は [[specdojo:ryu-guide|流（進め方）ガイド]] を参照してください。
- 実行の中断・再開と統合後の review は [[specdojo:exec-operation-guide|exec運用ガイド]] を参照してください。

## 1. register 経路と exec run --deliverable の違い

成果物や kata を単発で作成・修正する経路には、`exec run --deliverable` と register 経由（`exec run --register`）の 2 つがあります。

| 観点               | `exec run --deliverable <localId>`             | register 経由（`exec run --register <PJR-ID>`）          |
| ------------------ | ---------------------------------------------- | -------------------------------------------------------- |
| 実行場所・隔離     | カレントの作業ツリーでそのまま実行（in-place） | git worktree で作業を安全に隔離（`--worktree` 推奨）     |
| ブランチ統合       | 統合ブランチへの merge commit を行わない       | 成功時に統合ブランチへ merge commit（1 項目 1 commit）   |
| 状態管理・レビュー | 状態イベントを記録せず、review 遷移もない      | `open -> in-progress -> review` と遷移し、人間が確認可能 |
| 台帳・監査履歴     | 登録簿に記録されない                           | 個票および `events/` 配下の変更履歴に残る                |

`exec run --deliverable` は作業場所でそのまま実行する軽量な経路ですが、worktree 隔離・統合・review・台帳の記帳を行いません。このため過去の版との互換性のために残されており、計画外や単発の作業であっても、成果物や kata を作る・直す際は変更の安全な隔離と台帳管理が揃った **register の経路（個票に approach を指定して `exec run --register` で実行）を推奨します**。

## 2. 個票の起票と approach・target の指定

register 経由で実行するには、個票に `approach` と `targets` を指定します。

`register add` で新規起票するときに `--approach` と `--target` を指定します。

```bash
# 成果物を作成・修正する todo を起票する例
specdojo register add \
  --project <project-id> \
  --type todo \
  --title "SpecDojo 設定ガイドの改訂" \
  --topic exec-config-guide-revision \
  --difficulty medium \
  --approach fully-guided \
  --target specdojo:exec-config-guide \
  --owner DEV
```

既存の個票へ追加または変更する場合は `register update` を使います。

```bash
specdojo register update \
  --project <project-id> \
  --id <PJR-ID> \
  --difficulty hard \
  --approach fully-guided \
  --target specdojo:exec-config-guide
```

個票 Frontmatter には次のように `approach` と `targets` が記録されます。

```yaml
specdojo:
  id: prj-0001:pjr-xxxx-exec-config-guide-revision
  type: project
  status: draft
  rulebook: specdojo:pjr-rulebook
  part_of:
    - prj-0001:pjr-index
  item_type: todo
  item_status: open
  priority: medium
  difficulty: medium
  owner: DEV
  approach: fully-guided
  targets:
    - specdojo:exec-config-guide
```

`approach` を指定した個票では、`targets` は **1 件だけ必須** です（schedule のタスクと同様に 1 件の成果物または 1 件の kata を対象にします）。例外は `cross-deliverable-check` で、既存の文書を 2 件以上指定します。

`difficulty` は `hard` / `medium` / `easy` のいずれかです。`exec run --register` と `orchestrator night` は、agent を CLI で指定していない段について `exec-defaults.yaml` の `routing` から executor・reporter・rate limit 対応を選びます。既存の個票で `difficulty` を省略した場合や表がない場合は、従来どおり agent 名簿の `priority` 順で自動選択します。CLI の指定は表より優先します。

## 3. 対象の指定方法と kata 保守 approach の選び方

`targets` に指定する対象文書の書き方と、kata 保守の進め方（`approach`）の選び方は次のとおりです。

### 3.1. 成果物を対象にする場合

- **対象（`targets`）**: 成果物カタログ（DCT）に定義されている成果物の文書 ID（doc id）を指定します（例: `prj-0001:cxd-specdojo`、`specdojo:exec-config-guide`）。プロダクト成果物の場合は `local_id` の canonical 形式（`<project-id>:<local_id>`）も受け付けます。まだ文書ファイルが作成されていない成果物であっても、カタログに定義されていればカタログで解決され、起票・実行できます。カタログにない成果物を対象にする条件は「組み合わせの検証とエラー」を参照してください。
- **進め方（`approach`）**: 成果物を作成・修正する進め方（`draft`（文脈を調べて下書き）、`fully-guided`（既存成果物の磨き込み）、`recipe-guided`、`freeform`、`bootstrap`、`retrofit`、`cross-deliverable-dedup`、`cross-deliverable-check`（採点の前に文書を通読して突き合わせる）など）から目的に応じて選びます。

`draft`・`fully-guided`・`recipe-guided` の edit plan は、カタログの `evidence_refs` を「実装エビデンスと未作成の依存」節へ展開します。列挙された実装は読み取り専用で、変更許可範囲と commit 対象には入りません。`evidence_refs` がない場合やカタログなしの場合も、それだけでは停止しません。未作成の `depends_on` はインラインコードと「未作成」で示し、内容を推測せず `_TODO_` / `_ASSUMPTION_` と次のアクションを残して進めます。資料が食い違うときの根拠の使い分けは [[specdojo:ryu-guide|流（進め方）ガイド]] を参照してください。

### 3.2. kata（型）を対象にする場合

既存の kata を直す場合は `*-maintenance`、新しい kata を作る場合は `*-authoring` を、kata の種別に合わせて選びます。どちらも、通常の「成果物 → 型」という参照の向きが逆になり、型そのものが編集の対象になります。

- **既存の kata を直す場合の対象（`targets`）**: kata の文書 ID（doc id）を指定します（例: `specdojo:pjr-rulebook`）。文書索引（doc-index）で解決されます。
- **新しい kata を作る場合の対象（`targets`）**: まだ存在しない kata ID を `<kata_authority>:<名前>-<種別>` の形で指定します。手本があれば `--source` に繰り返し指定します（省略可）。

| kata の種別 | 既存を直す approach    | 新しく作る approach  | 対象となる文書                                                    |
| ----------- | ---------------------- | -------------------- | ----------------------------------------------------------------- |
| rulebook    | `rulebook-maintenance` | `rulebook-authoring` | 作成ルール、規律、品質基準（例: `specdojo:pjr-rulebook`）         |
| recipe      | `recipe-maintenance`   | `recipe-authoring`   | 実行手順、運用レシピ（例: `specdojo:exec-human-finalize-recipe`） |
| sample      | `sample-maintenance`   | `sample-authoring`   | 実例、サンプル成果物                                              |
| template    | `template-maintenance` | `template-authoring` | 雛形、テンプレート（例: 個票や成果物のテンプレート）              |

次は、既存の文書を手本に新しい rulebook を作る個票の起票例です。起票後の実行は「実行手順の流れ」と同じです。

```bash
specdojo register add \
  --project <project-id> \
  --type todo \
  --title "支払い設計の rulebook の新設" \
  --topic payment-rulebook-authoring \
  --approach rulebook-authoring \
  --target <kata_authority>:payment-rulebook \
  --source <source-doc-id-or-path> \
  --owner DEV
```

成果物と型を一組で作る `bootstrap` との使い分け、`--source` に書ける形、配置先は [[specdojo:kata-guide|型の活用ガイド]] を参照してください。

## 4. 組み合わせの検証とエラー

`approach` と対象の組み合わせに誤りがある場合は、**起票・更新の時点（`register add` / `register update`）および実行の時点（`exec run --register` / `exec plan --register`）** で検証され、エラーで停止します。

- 成果物を対象に `rulebook-maintenance` などの kata 保守 approach を指定した場合、または kata 文書を対象に `fully-guided` などの成果物作成 approach を指定した場合は、種別の不一致として拒否されます。
- 対象が次の条件で解決できない場合もエラーになります。
  - 成果物: カタログを設定した project では、カタログで解決します。カタログにない文書には `--target-path` と `--target-rulebook` の両方が必要です。カタログのない project では、既存文書は文書索引と frontmatter から解決し、新規文書には同じ 2 つの指定が必要です。カタログなしで使える approach などの詳細は [[specdojo:command-reference-register|CLIコマンドリファレンス（register）]] の「register add」を参照してください。
  - 既存の kata（`*-maintenance`）: 文書索引で解決します。
  - 新しい kata（`*-authoring`）: 未作成の ID を受け付けます。既存の ID を指定した場合と、`--source` の手本が見つからない場合はエラーになります。
- `approach` を指定しながら `--target` を省略した場合や、件数が「個票の起票と approach・target の指定」の決まりに合わない場合もエラーになります。

## 5. plan の生成と owner の扱い

`exec run --register`（または `exec plan --register`）で生成される plan は、通常の register plan ではなく、schedule と共通の approach テンプレートを用いた plan になります。

- **完了条件の合成**: 成果物カタログ（DCT）の `done_criteria` と、個票の「完了条件」の章に記載された条件の **両方が plan に載ります**。DCT の `done_criteria` を基本とし、個票の完了条件を追加の条件として併記します。
- **kata 保守の plan**: 指定された kata の文書 ID を編集対象とします。カタログ上でその kata を一意に宣言している成果物があれば根拠として併記し、共有または未宣言の場合は kata 単独の保守 plan を生成します。
- **owner の扱い**: schedule のタスクで使われる `owner_rules`（トラック別の自動解決規則）は参照せず、**個票の `owner`（例: `DEV`）をそのまま plan の担当（owner）として使用します**。

## 6. 実行手順の流れ

起票から完了までの一連のコマンド実行手順は次のとおりです。

```bash
# 1. todo 個票を起票する（コマンドは「個票の起票と approach・target の指定」の例）

# 2. （任意）事前に生成される plan の内容を確認する
specdojo exec plan --project <project-id> --register <PJR-ID>

# 3. worktree 隔離で agent を実行する
specdojo exec run --project <project-id> --register <PJR-ID> --worktree

# 4. agent が成功すると成果物が統合ブランチへマージされ、個票が review 状態に遷移する
#    成果物と対応結果を確認し、問題なければ close する
specdojo register close \
  --project <project-id> \
  --id <PJR-ID> \
  --conclusion "設定ガイドを改訂し検証を通過"
```

## 7. 文脈を渡して段階的に作成する手順

成果物をゼロから作成する場合や、技術スタックの選定などの調査を伴う場合は、成果物の雛形作成から文脈の記入、下書き（`draft`）、磨き込み（`fully-guided`）、人間の確定（`finalize`）へと段階的に個票を分けて進めます。

### 7.1. 5つの段階と役割分担

成果物作成の流れは、次の 5 段階で役割を分担します。

| 段階                    | 実行主体 | approach       | 役割と進め方                                                                                                                                             |
| ----------------------- | -------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. 雛形作成（scaffold） | CLI / 人 | -              | `deliverable scaffold` で成果物のファイル雛形を生成する                                                                                                  |
| 2. 文脈の記入           | 人       | -              | 成果物内に `_CONTEXT_:` を記入、または個票の `入力`（`--input`）で前提・制約・調査委任の指示を渡す                                                       |
| 3. 下書き（draft）      | agent    | `draft`        | 文脈で任された範囲を調査・選定して下書きする。選定値を提案として示し、出典と選定理由を result に記録する。反映した `_CONTEXT_:` は削除して result に写す |
| 4. 磨き込み（refine）   | agent    | `fully-guided` | 既存成果物を型（rulebook / recipe / sample）に照らして構造・用語・整合性を磨き込む（磨き込み専用）。新たな調査や外部情報の追加は行わない                 |
| 5. 確定（finalize）     | 人       | `finalize`     | `done_criteria` や未反映の文脈指示（`_CONTEXT_:` の残り）がないことを確認し、成果物の `status` を `ready` へ昇格する                                     |

### 7.2. 個票の分割と `depends_on` による連携

この流れをプロジェクト登録簿（register）で進める場合は、`draft`、`fully-guided`、`finalize` の各段階を個票（`todo`）として起票し、`depends_on` で先行タスクに依存させて順に実行します。

たとえば、フロントエンドの技術スタック詳細定義（TSD）を「静的サイトで主流の技術スタックで書く」と指示して段階的に作成する場合の手順は次のとおりです。

```bash
# 1. 雛形を作成する
# カタログにある成果物を 1 件だけ指定して作成する場合:
specdojo deliverable scaffold \
  --project prj-0001 \
  --target prj-0001:tsd-frontend-site

# カタログにない成果物を雛形にする場合は --target-path と --target-rulebook を指定する:
specdojo deliverable scaffold \
  --project prj-0001 \
  --target prj-0001:tsd-custom-tool \
  --target-path docs/ja/projects/prj-0001/architecture/tsd-custom-tool.md \
  --target-rulebook specdojo:tsd-rulebook
```

`deliverable scaffold` は `--target <doc-id>` で成果物を 1 つだけ指定して雛形を作成できます。カタログにない成果物は、`--target-path` と `--target-rulebook` を添えて作成します。また、`specdojo:tsd-rulebook` のように template を持たない（`template` の宣言が無い、または `not-needed` の）rulebook であっても、最小構成の雛形（frontmatter、見出し、本文の `_TODO_`）が生成されます。その際、雛形 frontmatter の `type` は rulebook の `deliverable_type`（TSD の場合は `architecture`）が自動設定されるため（未宣言なら `project`）、`docs-lint` の `frontmatter-deliverable-type` 検証をそのまま通過できます。

```bash
# 2. 成果物に文脈を記入する（または個票の --input で渡す）
#    生成された docs/.../tsd-frontend-site.md の先頭章などに次のように記入する:
#    _CONTEXT_: 静的サイトで主流の技術スタック（Astro 等）を調査し、採用理由・全体構成・導入手順を下書きしてください。

# 3. 下書き（draft）の個票を起票する（対話から得た前提は --input でも渡せる）
specdojo register add \
  --project prj-0001 \
  --type todo \
  --title "フロントエンドTSDの下書き（draft）" \
  --topic tsd-frontend-draft \
  --difficulty medium \
  --approach draft \
  --target prj-0001:tsd-frontend-site \
  --input "静的サイトで主流の技術スタック（Astro 等）を調査して選定する" \
  --owner DEV

# 4. 磨き込み（fully-guided）の個票を起票し、draft 個票に依存させる
specdojo register add \
  --project prj-0001 \
  --type todo \
  --title "フロントエンドTSDの磨き込み（fully-guided）" \
  --topic tsd-frontend-refine \
  --difficulty medium \
  --approach fully-guided \
  --target prj-0001:tsd-frontend-site \
  --depends-on <DRAFT-PJR-ID> \
  --owner DEV

# 5. 確定（finalize）の個票を起票し、fully-guided 個票に依存させる
specdojo register add \
  --project prj-0001 \
  --type todo \
  --title "フロントエンドTSDの確定（finalize）" \
  --topic tsd-frontend-finalize \
  --difficulty easy \
  --approach finalize \
  --target prj-0001:tsd-frontend-site \
  --depends-on <REFINE-PJR-ID> \
  --owner PO
```

### 7.3. 順次実行と引き継ぎ

起票した個票は、`depends_on` の順序に従って実行します。

1. **下書き（draft）の実行**:
   `exec run --register <DRAFT-PJR-ID> --worktree` を実行します。agent は成果物内の `_CONTEXT_:` や個票の `入力` を読み取り、技術スタックを調べて下書きします。反映した `_CONTEXT_:` は削除され、元の指示と選定理由は draft の result に記録されます。実行完了後に内容を確認し、`register close` します。
2. **磨き込み（fully-guided）の実行**:
   draft が完了したら、後続の `exec run --register <REFINE-PJR-ID> --worktree` を実行します。agent は draft で作成された草案を rulebook や recipe に適合するように磨き込みます。この段では外部調査を行わず、既存の草案の構造・記述を整理します。実行完了後に内容を確認し、`register close` します。
3. **人間による確定（finalize）**:
   人が成果物を確認し、`done_criteria` を満たしていること、未反映の `_CONTEXT_:` が残っていないことをチェックします。問題がなければ `status` を `ready` へ昇格し、個票を close します。

夜間や自動でまとめて実行する場合は、`exec queue` でこれらを 1 本の列に予約して順に流します（[[specdojo:command-reference-exec|CLIコマンドリファレンス（exec）]] の「exec queue」）。

`depends_on` を持つ後続は、先行の項目が `done` か `decided` になるまで始まりません。統合が済んでも項目が `review` のままなら、後続の段はエラーになり、列はそこで止まります。列で続けて流すときは、先行の段に `--post-review` を付けて、統合後の review に通った項目を自動で close させます。

```bash
specdojo exec queue add 20261206-tsd-draft --project prj-0001 \
  --step "exec run --register <DRAFT-PJR-ID> --worktree --post-review" \
  --step "exec run --register <REFINE-PJR-ID> --worktree"
specdojo exec queue run 20261206-tsd-draft --project prj-0001
```

review に通らなかった `todo` は `waiting` になり、理由が個票の `block_reason` に残ります。成果は統合済みで、列はその段の失敗として止まります（`stopped`）。review の result の指摘を確かめ、次のどちらかで続けます。

- 直しが要る: 個票に直す内容を足し、同じ `exec queue run` を流します。列は止まった段から始まり、同じ項目を `--post-review` 付きで流し直します。review に通れば、後続の段へ進みます。
- 直しが要らない: 個票の「作業内容」の表を実績に合わせ、`register close` します。止まった列は取り消し、残りの段だけの列を別の ID で作って流します。

```bash
specdojo exec queue cancel 20261206-tsd-draft --project prj-0001 --msg "DRAFT は close 済み"
specdojo exec queue add 20261206-tsd-refine --project prj-0001 \
  --step "exec run --register <REFINE-PJR-ID> --worktree"
specdojo exec queue run 20261206-tsd-refine --project prj-0001
```

`done` になった項目の `exec run --register` はエラーになるため、close した後に同じ列を流すと、止まった段でまた止まります。列の外で項目を流し直して `done` にした場合も、同じく残りの段で列を作り直します。

verdict ごとの遷移は [[specdojo:exec-operation-guide|exec運用ガイド]] の「register統合後のreviewと自動close」を参照してください。確定（finalize）は人が行うため、列に入れません。
