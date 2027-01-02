---
specdojo:
  id: specdojo:command-reference-deliverables
  type: reference
  status: draft
  part_of:
    - specdojo:command-reference
---

# CLIコマンドリファレンス（成果物と計画）

CLI Command Reference: Deliverables and Planning

`catalog`・`deliverable`・`schedule`・`timeline`・`index`・`watch`・`build`・`trace`・`test-docs` の用途、代表例、主要オプションを説明します。

**対象範囲**

- `catalog`・`deliverable`・`schedule`・`timeline`・`index`・`watch`・`build`・`trace`・`test-docs` の各コマンド

**ここで引けるもの**

- コマンドごとの用途と実行例、主要オプション、入力と出力の形

**詳細の参照先**

- 共通オプション、安定度の区分、ほかのコマンドの置き場は [[specdojo:command-reference|CLIコマンドリファレンス]] を参照してください。
- 運用上の判断と手順は「関連ガイド」に挙げた各ガイドを参照してください。

## 1. catalog / deliverable

`catalog` は成果物カタログ（`dct-*.yaml`）を扱います。

| コマンド                     | 用途                                                                                       | 例                                                                                               |
| ---------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| `catalog scaffold`           | テンプレートから `dct-*.yaml` を生成する                                                   | `specdojo catalog scaffold --project prj-0001`                                                   |
| `where catalog`              | catalog 関連パスを表示する                                                                 | `specdojo where catalog --project prj-0001`                                                      |
| `catalog validate`           | `dct-*.yaml` を検証する                                                                    | `specdojo catalog validate --project prj-0001`                                                   |
| `catalog rewrite-repo-paths` | カタログのパスを `<repo>:<path>` へ書き換え、grade の結果を `grade/results/<repo>/` へ移す | `specdojo catalog rewrite-repo-paths --project prj-0001 --map '/docs/ja/product/=cli' --dry-run` |
| `build --only catalog`       | `generated/dct-*.md` を生成する                                                            | `specdojo build --only catalog --project prj-0001`                                               |

主要オプション:

| オプション                     | 用途                                                                               |
| ------------------------------ | ---------------------------------------------------------------------------------- |
| `--size <size>`                | `small` / `medium` / `large` / `full` の成果物セットを選ぶ（後述）                 |
| `--project-id <id>`            | 生成ファイルに埋め込む project ID を上書きする                                     |
| `--domain <domain>`            | `catalog scaffold` の対象をtemplateの`domain`で絞る（反復・カンマ区切り）          |
| `--var <NAME=value>`           | `catalog scaffold` で`_NAME_` placeholderを置換する（反復可能）                    |
| `--plan`                       | 保存済みの `dct-plan-<domain>.yaml` から決定論的に生成する                         |
| `--dry-run`                    | `--plan` の生成結果と既存ファイルとの差分を、書き込まずに表示する                  |
| `--dct <name>`                 | `deliverable scaffold` の対象を特定の `dct-*.yaml` に絞る（後述）                  |
| `--target <doc-id>`            | `deliverable scaffold` で特定の成果物 1 件だけを雛形にする（`--dct` との併用不可） |
| `--target-path <path>`         | カタログにない成果物の配置パス（`--target` と `--target-rulebook` と併用）         |
| `--target-rulebook <rulebook>` | カタログにない成果物の rulebook 文書 ID（`--target` と `--target-path` と併用）    |
| `--force`                      | 既存ファイルを上書きする                                                           |

設定の `output_locale` を `en` にすると、`generated/dct-*.md` と索引の見出し・表の列・説明、`catalog` の画面の表示とエラーを英語で書きます（[[specdojo:specdojo-config-reference|SpecDojo設定リファレンス]]）。カタログに書いた名称や概要は訳しません。`catalog plan prompt` が出す agent への指示も、同じ言語で書きます。

### 1.1. catalog scaffold

`catalog scaffold`は、`--domain`を省略すると従来どおりすべてのDCT templateを対象にします。指定した場合は、ファイル名ではなくtemplate内の`domain`が一致するものだけを生成します。存在しないdomainを指定した場合は、部分的な生成を行わずエラーで終了します。

`--var`はtemplate内の文字列に含まれる`_NAME_`を置換します。`local_id`、`path`、`depends_on`、名称、概要、注記も同じ値で展開されます。`PROJECT_ID`は予約済みであり、project IDの上書きには`--project-id`を使用します。変数指定後もplaceholderが残る成果物はカタログに入れず、残っている成果物と、名前を決めて足すコマンドの例を画面に示します。

`--size` を省略すると `dct-index.yaml` の `size` を使います。規模ごとの型の組と選ぶ目安は [[specdojo:dct-index-rulebook|成果物カタログ（インデックス）作成ルール]] の「メタ情報と規模の決め方」を参照してください。規模に入らない成果物への `depends_on` は、その成果物の依存先へつなぎ替えます。作る成果物が無い領域のファイルは作りません。

既存の `dct-*.yaml` は変えず、足りないファイルだけを作ります。`--force` を付けると雛形から書き直しますが、今のカタログにある成果物が消えるファイルは書き直さず、消える `local_id` を示して終了コード 1 にします。作ったファイルの領域が `dct-index.yaml` に無い場合は、宣言するよう案内します。

```bash
specdojo catalog scaffold \
  --project prj-0001 \
  --size full \
  --domain data-flow,data-model \
  --domain business-model \
  --var TERM=specdojo \
  --var DOMAIN=specdojo
```

### 1.2. catalog validate

`catalog validate` は、各成果物の `done_criteria[].viewpoint` を project の観点定義（`viewpoints_path` の継承を解決した結果。未設定なら共通の観点定義）と突き合わせます。観点定義に無い観点はエラーにし、ファイル・`local_id`・観点 ID を表示します。成果物として採点する項目で `grade_targets` が `deliverable` を含まない観点（例: `grade_targets: [kata]` の `vp-qe-kata-conformance`）も、成果物の採点で使えないためエラーにします。`grade_targets` を省いた観点は通します。型の置き場（`docs/ja/specdojo/` の `rulebooks`・`recipes`・`samples`・`templates`）と `trash` の項目は成果物として採点しないため、観点の存在だけを確かめます。`viewpoints_path` を指定していてファイルが無い project では、観点の検査を飛ばして警告を 1 件出します。

成果物の項目が `status: deprecated` の文書か `trash` の下を指すときは、ファイル・`local_id`・パスを示して警告します（終了コードは変えません）。

`done_criteria[].roles` は、標準ロールと `roles_path` のロール定義（`pm-roles.yaml`）の Role code に突き合わせます。どちらにも無い code はエラーにし、ファイル・`local_id`・使える code を表示します。ロール定義の code が形に合わないとき、同じ code が 2 回あるときも、場所と直し方を示してエラーにします。code の形は [[specdojo:people-and-organization-definition-standard|人と組織の定義標準]] の「独自のロールを足す」を参照してください。

### 1.3. catalog rewrite-repo-paths

`catalog rewrite-repo-paths` は、リポジトリを分ける日に一度だけ流す移行の道具です。`--map <prefix>=<repo>[:<replacement>]`（繰り返し可）で対応表を渡します。`<repo>` は `repos` の名前で、`cli`・`vscode` は決め打ちしません。`<replacement>` を省くと接頭辞を含むパスをそのまま `<repo>:` の後ろに残し、空（`vscode:`）にすると接頭辞を取り除きます。長い接頭辞を優先します。

- カタログの `base_path`・`path`・`trash`・`trash_path`（`evidence_refs[].path` を含む）のうち、接頭辞に当たる値を `<repo>:<path>` へ書き換えます。コメントと書式は保ちます。対応表に当たらない値と、すでに対応表の repo で修飾された値は変えません。対応表にない `<name>:` の接頭辞は変えず、`skipped` に出します。
- `execution/grade/results/` 直下の結果のうち、`path` が対応表に当たるものを `grade/results/<repo>/` へ移し、1 行目の `$schema=` の相対パスを 1 階層深く直します。あわせて結果の本文の `path` を、`repos` で宣言した `path` を起点にした project root からの相対パス（例: `../specdojo-cli/docs/ja/specdojo/samples/bdd-sample.yaml`）へ書き換えます。grade の読み手（`grade validate`・結果の一覧・再評価の選び方など）はこの形で照合するためです。文書の内容のハッシュ（`content_hash`）とほかの項目は変えません。
- 対応表の repo が `repos` で宣言されていない結果は、本文の `path` を作れないため移さず、`skipped` に出します。先に `repos` を宣言します。
- `grade/results/<repo>/` に移し終えていて、本文の `path` が古い形のまま残る結果（以前の版の道具で移したもの）は、その場で本文の `path` だけを直します。
- カタログの計画（`plans/dct-plan-*.yaml`）は対象外です。計画の `inputs[].path`・`template.path` は判定したときに読んだ入力の記録で、計画からカタログを作る `catalog scaffold`・`catalog plan validate` はこれらのパスを開かないため、履歴として当時の形のまま残します。
- `--dry-run` は、書き換え・移動の件数と対象を JSON で出し、ファイルは変えません。`gradeResultMoves` は移す件数、`gradeResultPathRewrites` は本文の `path` を書き換える件数で、`gradeResults[]` の各要素に `pathFrom`・`pathTo` を出します。2 回目は 0 件です。移す先に同名のファイルがあるときは、何も変えずに終了コード 1 で止まります。stage と commit はしません。

### 1.4. deliverable

`deliverable` はカタログが指す、人が編集する成果物ファイル本体を扱います。

| コマンド               | 用途                                                                    | 例                                                                          |
| ---------------------- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `deliverable scaffold` | `dct-*.yaml` が指す成果物ファイル本体を生成する                         | `specdojo deliverable scaffold --project prj-0001`                          |
| `deliverable trash`    | 非推奨化した成果物ファイルを `trash` ディレクトリへ移動する（idは不変） | `specdojo deliverable trash --project prj-0001 --local-id cdfd-deprecation` |

`--dct <name>` で対象を特定の `dct-*.yaml` に絞れます。`name` は `dct-` プレフィックスや `.yaml` の有無を問わず、ドメイン名（例: `project-definition`）でも一致します。カンマ区切りまたは複数回指定で複数のカタログを対象にできます。指定名に一致する `dct-*.yaml` がない場合はエラーで終了します。

`deliverable scaffold` が使用する template は、各成果物の `rulebook` を辿り、rulebook frontmatter の `template` 文書 ID から解決します。同じ rulebook を参照する成果物は template を共有できます。`template: not-needed`、`template: undecided`、項目省略では template を使用せず、最小雛形を生成します。`local_id` と同名の template を暗黙には探索しません。

```bash
specdojo deliverable scaffold --project prj-0001 --dct project-definition
specdojo deliverable scaffold --project prj-0001 --dct dct-project-definition.yaml,dct-project-management.yaml
```

`--target <doc-id>` で成果物を 1 件だけ指定して雛形を作成できます（`--dct` とは併用できません）。カタログに登録されている成果物は、カタログの配置・rulebook・template の情報から 1 件だけ雛形を生成します。

カタログにない成果物は `--target-path <path>` と `--target-rulebook <rulebook>` をあわせて指定することで雛形を作成できます。パスの検証（リポジトリの中か、ファイル名か、ほかの文書が使っていないか）は register の `--target-path` と同じ規則で行われます。

`--dry-run` を指定するとファイルへの書き込みを行わず、作成予定（`Would create: <path>`）のみを表示します。既存ファイルがある場合は、`--force` が指定されていない限りスキップされます。

```bash
# カタログにある成果物を 1 件だけ雛形にする
specdojo deliverable scaffold --project prj-0001 --target prj-charter

# カタログにない成果物を雛形にする
specdojo deliverable scaffold --project prj-0001 --target my-spec \
  --target-path docs/ja/product/my-spec.md \
  --target-rulebook specdojo:cdfd-rulebook
```

`deliverable scaffold` の生成方針と `specdojo build` に含めない理由は [[specdojo:waza-guide|技の全体ガイド]] の `deliverable scaffold の生成方針`、生成系動詞の使い分けは同ガイドの `生成系動詞の標準`、成果物カタログから Schedule への展開は [Schedule設計ガイド](../guides/schedule-design-guide.md) の `成果物カタログとの責務分担` を参照します。

### 1.5. catalog plan（成果物インスタンスの判定）

`catalog plan` は、data-flow 等の上流成果物からどの成果物インスタンスが必要かを agent が判定した結果（`dct-plan-<domain>.yaml`）を扱います。判定結果はカタログディレクトリ配下の `plans/` に保存し、後続の決定論的ジェネレーターの入力にします。

| コマンド                | 用途                                                          | 例                                                                     |
| ----------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `catalog plan prompt`   | agent へ渡す判定指示（入力文書・出力規約）を出力する          | `specdojo catalog plan prompt --project prj-0001 --domain data-flow`   |
| `catalog plan scaffold` | 判定計画の骨組みを作る、または agent の判定結果を検証保存する | `specdojo catalog plan scaffold --project prj-0001 --domain data-flow` |
| `catalog plan validate` | 保存済みの `dct-plan-*.yaml` を検証する                       | `specdojo catalog plan validate --project prj-0001`                    |

主要オプション:

| オプション          | 用途                                                       |
| ------------------- | ---------------------------------------------------------- |
| `--domain <domain>` | 対象ドメインを指定する（`prompt` / `scaffold` は必須）     |
| `--input <path>`    | data-flow 以外の上流成果物を入力として明示する（反復可能） |
| `--from <path>`     | agent が出力した判定計画を検証して正準パスへ保存する       |
| `--out <path>`      | `catalog plan prompt` の出力をファイルへ書き出す           |
| `--dry-run`         | 書き込まずに差分を表示する                                 |
| `--force`           | 既存の判定計画を上書きする                                 |

運用手順は次のとおりです。

```bash
specdojo catalog plan prompt --project prj-0001 --domain data-flow --out logs/dct-plan-prompt.md
# 上記の指示で agent に判定させ、出力 YAML を保存先候補へ書き出す
specdojo catalog plan scaffold --project prj-0001 --domain data-flow --from <agent-output>.yaml
specdojo catalog plan validate --project prj-0001 --domain data-flow
specdojo catalog scaffold --project prj-0001 --domain data-flow --plan --dry-run
specdojo catalog scaffold --project prj-0001 --domain data-flow --plan
```

`catalog plan scaffold` は、`--from` を省略すると入力文書と未確定事項だけを埋めた骨組みを作ります。既存の判定計画がある場合は上書きせず、差分を表示して終了します。上書きは `--force` で明示します。

判定に使う data-flow 成果物が 1 件も無いドメインでは、`--input` で上流成果物を明示しない限りエラーで終了します。`trash/` へ移動した非推奨成果物は入力に含めません。既に `dct-<domain>.yaml` があるドメインでは、既存カタログを基準線として入力に記録し、差分レビューを促す警告を出します。

検証では、スキーマ適合に加えて、template との対応、placeholder の解決、パターンA / パターンBの整合、`local_id` の重複、`depends_on` の解決を確認します。未解決の placeholder や根拠の無い判断はエラーになり、`open_questions` へ移すよう促されます。

`catalog scaffold --plan` は判定済み plan と同じ `domain` の template をすべて読み、通常の scaffold と同じ `min_size`・placeholder・`part_of`・group・base path 規則で `dct-<domain>.yaml` を生成します。物理分割 template は `dct-<domain>-<part>.yaml` のまま生成します。検証エラーや既存ファイル競合が一件でもあれば、その domain のファイルは一件も書き込みません。既存内容を変更する場合は、`--dry-run` の差分を確認してから `--force` を指定します。

判定計画をスキーマ単体で検証する場合は次を実行します。

```bash
npm run validate:schema:file -- \
  --schema docs/specdojo/schemas/v1/dct-plan.schema.yaml \
  --data "docs/ja/**/plans/dct-plan-*.yaml" --allow-empty
```

## 2. schedule

`schedule` は `sch-strategy-<track>.yaml` から `sch-track-<track>.yaml` を生成します。

| コマンド                | 用途                                    | 例                                                                         |
| ----------------------- | --------------------------------------- | -------------------------------------------------------------------------- |
| `build --only schedule` | strategy から track schedule を生成する | `specdojo build --only schedule --project prj-0001 --track launch --force` |
| `where schedule`        | schedule 関連パスを表示する             | `specdojo where schedule --project prj-0001`                               |

設定の `output_locale` を `en` にすると、生成する strategy と track の題名・段や節目の名前・注記と、画面のエラーと警告を英語で書きます（[[specdojo:specdojo-config-reference|SpecDojo設定リファレンス]]）。段の `description`（agent への指示）も同じ言語で書きます。track の段や節目の名前は strategy から写すため、言語を切り替えたら `schedule strategy generate --force` で strategy を作り直してから track を生成します。手で書いた題名と注記は、作り直しても変えません。

### 2.1. build --only schedule

主要オプション:

| オプション        | 用途                                         |
| ----------------- | -------------------------------------------- |
| `--track <track>` | 生成対象 track を指定する                    |
| `--force`         | 既存の `sch-track-<track>.yaml` を上書きする |
| `--dry-run`       | 生成予定を確認する                           |

`--track` で指定した `sch-track-<track>.yaml` だけを生成・上書きします。プロジェクト共通の `sch-milestones.yaml` は、同じ `schedule_path` にある全 `sch-strategy-*.yaml` から再構築するため、指定外 track のマイルストーンも保持されます。既存 ID の表示順は維持し、新規 ID は末尾へ追加します。全 strategy のいずれかが不正、project ID が不一致、またはマイルストーン ID が重複している場合は、生成物を書き込まずに停止します。strategy の `scope.catalogs` と `include_kinds` から成果物が 1 件も出ない場合も、空の track を書かずに終了コード 1 で停止します。

Schedule設計の詳細は [Schedule設計ガイド](../guides/schedule-design-guide.md) を参照します。

### 2.2. schedule strategy（決定論的な strategy 生成）

`schedule strategy generate` は、DCT、epic、strategy の `approach_rules`、Kata の保存済み grade、標準 strategy profile から `sch-strategy-<track>.yaml` を生成します。grade の記録が無い配布物の Kata（eject していないもの）は利用可能とみなし、`WARN:` に示します。範囲は既存 strategy の scope、対象 track の epic の `domains`、互換用 `tml-index.yaml` の順に解決します。先に strategy へ scope と成果物別 intent を宣言してください。

```bash
specdojo schedule strategy generate \
  --project prj-0001 \
  --track data-model \
  --default-owner ARC \
  --gate-owner PM \
  --milestone-owner PM \
  --dry-run
specdojo schedule strategy generate \
  --project prj-0001 \
  --track data-model \
  --default-owner ARC \
  --gate-owner PM \
  --milestone-owner PM
```

主要オプション:

| オプション                 | 用途                                                               |
| -------------------------- | ------------------------------------------------------------------ |
| `--owner <local_id=ROLE>`  | 一成果物の主担当を明示する（反復可能）                             |
| `--default-owner <ROLE>`   | 既存 strategy から解決できない成果物の既定主担当                   |
| `--gate-owner <ROLE>`      | 生成する phase gate の owner                                       |
| `--milestone-owner <ROLE>` | 生成する group milestone の owner                                  |
| `--pass-owner <ROLE>`      | owner が複数にまたがる横断 pass の主担当                           |
| `--no-bootstrap-ordering`  | 非 bootstrap 成果物を代表 bootstrap の後へ置く既定動作を無効にする |
| `--dry-run` / `--force`    | 差分だけを表示する / 確認済みの差分で既存 strategy を上書きする    |

主担当の解決順は `--owner`、既存 strategy の `owner_rules`、`--default-owner` です。DCT の `done_criteria.roles` はレビュー担当であり、主担当として複製しません。主担当、gate / milestone / pass owner を決定できない場合、または `pm-roles.yaml` に存在しない場合は推測せず停止します。

書き込み前に intent の網羅・重複、追加パラメータ、都度収集した facts、必要な grade、scope で選択した全 `kind: work` の網羅、`scope.catalogs[].local_ids` の実在、strategy schema、project ID、参照、milestone ID 重複、`schedule build --dry-run` 相当を検証します。catalog の `local_ids` を省略した場合は従来どおり対象 kind の全成果物、指定した場合はその部分集合だけを生成します。不足時は暫定値で進めず停止します。既存 strategy は `--force` なしで保護し、同一内容の再生成は `Unchanged` として書き込みません。生成後は `schedule build --track <track> --force`、`exec refresh` の順に既存コマンドを実行します。

## 3. timeline（非推奨）

`tml-index.yaml`・`timeline_path` は非推奨であり、`timeline build` と `timeline where` は 0.10.0 で削除しました。全体計画は epic で管理し、`dashboard build` で `execution/generated/` に表と未作成カタログの一覧を生成します。保存先確認には `specdojo where timeline` を使用します。epic のない track は全体計画に出しません。期間と範囲の扱いは [[specdojo:register-operation-guide|登録簿運用ガイド]]、移行手順は [[specdojo:timeline-design-guide|Timeline からの移行ガイド]] を参照してください。

| コマンド                 | 用途                                             | 例                                                   |
| ------------------------ | ------------------------------------------------ | ---------------------------------------------------- |
| `build --only dashboard` | epic に基づく全体計画を含む dashboard を生成する | `specdojo build --only dashboard --project prj-0001` |
| `where timeline`         | 互換用 timeline の関連パスを表示する             | `specdojo where timeline --project prj-0001`         |

## 4. index

`index` は frontmatter の `id` とファイルパスのインデックスを扱います。

`.specdojo/index-config.yaml` の `nested_id_files[].file` は、リポジトリルートからの相対パスまたは glob を受け付けます。例: `docs/ja/projects/*/030-project-management/pm-review-viewpoints.yaml`。一致する各ファイルへ同じ `collect_from` を適用し、一致するファイルが無ければ収集しません。

| コマンド                    | 用途                                                                                                             | 例                                                      |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `build --only index`        | `.specdojo/doc-index.json` を生成する（書く前に `doc-index.schema.yaml` で検査し、通らない形は書かずに失敗する） | `specdojo build --only index`                           |
| `index kata-column --check` | 成果物リファレンスの「型」の列の鮮度と、ready の rulebook が引く型の status を検査する                           | `specdojo index kata-column --check`                    |
| `index lookup`              | ID からパスを返す                                                                                                | `specdojo index lookup specdojo:prj-overview-rulebook`  |
| `index replace`             | `[[id]]` を Markdown リンクまたは path に展開する                                                                | `specdojo index replace --format path <plan-path>`      |
| `index stale-translations`  | 正本より古くなった翻訳を一覧にする                                                                               | `specdojo index stale-translations`                     |
| `index history`             | doc id から文書の変更の履歴を出す                                                                                | `specdojo index history specdojo:prj-overview-rulebook` |
| `index broken-refs`         | プロダクト文書とプロジェクト文書の、指す先のない参照を全件数える                                                 | `specdojo index broken-refs --project prj-0001`         |

### 4.1. build --only index

`build --only index` は索引と合わせて、成果物リファレンス（`docs/ja/specdojo/references/deliverables-reference.md`）の「型」の列を rulebook の frontmatter から更新します。`index kata-column --check` は列を書き換えず、古ければ終了コード 1 で `build --only index` の実行を案内します（`npm run check:kata-column`）。`--check` なしの `index kata-column` は従来どおり列を書き込みますが非推奨で、標準エラーへ警告を出します。

`index kata-column` は、`ready` の rulebook の `recipe`・`sample`・`template` が `ready` でない型を指す組も標準エラーへ警告します。終了コードは変えません。`deprecated` などの `ready` でない rulebook と、`not-needed`・`undecided` の欄は対象外です。

```text
Warning: ready rulebook specdojo:tsd-rulebook references sample specdojo:tsd-sample (status: draft)
```

### 4.2. index lookup

`index lookup <id>` は、索引に無い ID を project の `repos` で宣言したリポジトリの `docs/` から探し、`<repo>:<path>` で返します（`--project <id>` で project を選びます）。修飾しない ID が 2 つ以上のリポジトリにある場合は曖昧として誤りにし、`<repo>:<id>` で書くよう案内します。手元に無いリポジトリを `<repo>:<id>` で指した場合も誤りです。

### 4.3. index history

`index history <id>` は、doc id の文書について `git log --follow` で名前の変更をたどり、commit の日付・短縮 hash・subject・commit の文の `Refs:` にある登録簿の項目 ID（例 `PJR-AB12`）を新しい順に出します。名前を変えた commit には変更前のパスも出します。登録簿の記帳の commit（`start`・`review`・`close` などの状態遷移、応答の公開、`chore(register)` の専用ブランチからの merge）は既定で除き、`--include-register` で含めます。`--limit <n>` で件数を絞り、`--json` で機械可読の出力にします。履歴は git から都度作り、生成物は保存しません。ID が索引に無ければ終了コード 1 です。

### 4.4. index stale-translations

`index stale-translations` は翻訳の `specdojo.translated_from.source_hash` と正本（`docs/<locale>/` の同じパス、`locale` の既定は `ja`）の現在のファイル全体の SHA-256 を比べます。翻訳時に `sha256sum <正本のパス>` で求めた値と翻訳日 `date`（引用符付き `YYYY-MM-DD`）を記録してください。frontmatter も含むため grade の `content_hash` と同じ範囲です。古い場合は `git log -p --since=<翻訳日> -- <正本のパス>` で変更を確認できます。未コミットの変更は `git diff -- <正本のパス>` でも確認してください。

frontmatter に書けない翻訳（YAML と、plan・result の雛形 `exec-templates`）は、`docs/<locale>/translated-from.yaml` の一覧に記録します。キーは `docs/<locale>/` からの相対パス、値は `source_hash` と `date` です。YAML は、正本に同じパスのファイルがあるか、一覧に載っているものだけを翻訳として数えます。Markdown は frontmatter の記録を先に使い、無いときだけ一覧を見ます。

```yaml
files:
  specdojo/samples/gl-sample.yaml:
    source_hash: <正本の SHA-256>
    date: "2026-12-24"
```

- `missing-translated-from`: 有効な `source_hash` または `date` が、frontmatter にも一覧にもありません。旧形式の `commit` のみの場合も、翻訳内容を確認してから記録を更新します。
- `source-missing`: 正本のファイルがありません。

既定では一覧を出すだけで終了コード 0 の警告です。`--strict` を付けると、新しい翻訳以外が 1 件でもあれば終了コード 1 にします。翻訳の自動書き換えや直しの起票は行いません。

### 4.5. index replace

`exec run` は agent に plan を渡す直前に `index replace --format path --missing keep` 相当の処理を行います。

### 4.6. index broken-refs

`index broken-refs` は、プロダクト文書とプロジェクト文書の全件で、指す先のない参照を探し、文書・行・ID と総件数を出します。読み取りだけで、`.specdojo/doc-index.json` も使いません。リリースの前の確認に使えます。

```text
docs/ja/projects/prj-0001/020-project-definition/prj-scope.md:42: prj-0001:prj-goals (wikilink, not-found)
app1:docs/ja/product/020-sales/bps-order.md:8: bds-cart (based_on, ambiguous)
Broken references: 2 in 2 documents (checked 310 references in 48 documents)
```

| 対象           | 内容                                                                                                                                                                                              |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 調べる文書     | `--project` の project（省略時は現在の project）の文書と、プロジェクトのリポジトリと `repos` で宣言したリポジトリのプロダクト文書（`docs/` のうち型と `projects/` を除いたもの）の Markdown・YAML |
| 調べる参照     | `[[id]]`・`[[id\|表示名]]` と、Frontmatter・YAML のメタ情報の `rulebook`・`part_of`・`based_on`・`supersedes`・`relations`・`targets` などの文書 ID                                               |
| 調べない文書   | `trash/`、実行の記録（`execution_path`）、登録簿の `events/`、`generated/`                                                                                                                        |
| 数えない書き方 | コードの囲みとインラインコードの中、`[[...]]` や `[[<id>]]` のような表記の説明、登録簿の項目 ID（`PJR-XXXX`）                                                                                     |

- ID は、project のリポジトリ、SpecDojo に同梱の文書、`repos` のリポジトリ、`external_projects` の順に探します。プロダクト文書の中の参照は、そのリポジトリの文書を先に探します。`[[id#見出し]]` は文書があるかだけを見ます。
- 括弧の中は、参照の場所（`wikilink` かメタ情報の項目名）と理由です。`not-found` はどこにも無い、`ambiguous` は 2 つ以上のリポジトリにあって決まらない、`wrong-prefix` は project の修飾を外せばある（プロダクト文書に project を付けている）ことを示します。
- 手元に文書が無い別の project への参照は確かめられないため、`Unverified references` に分けて示し、件数に入れません。
- `repos` のリポジトリが手元に無いときは、数え漏れを防ぐため終了コード 1 で止まります。メタ情報を読めない文書は `Unreadable documents` に示し、終了コードを 1 にします。
- 参照切れが 0 件なら終了コード 0、1 件以上なら 1 です。`--json` は `total`・`broken`・`unverified`・`unreadable` などを持つ JSON を出します。
- 登録簿の一覧が無いと、個票の `part_of` が切れて見えます。一覧が無いときは止まるため、先に `specdojo build --only register` を流してください。

## 5. watch / build

| コマンド              | 用途                                        | 例                                                 |
| --------------------- | ------------------------------------------- | -------------------------------------------------- |
| `watch`               | ファイル変更を監視して対象 build を実行する | `specdojo watch --project prj-0001 --scope exec`   |
| `build`               | 設定に応じた生成物を順に再生成する          | `specdojo build --project prj-0001`                |
| `build --only <区分>` | 指定した区分だけを生成する                  | `specdojo build --only catalog --project prj-0001` |

### 5.1. build

`build` は `exec refresh` → catalog → register → yaml-pages → dashboard → index の順に、設定された段を実行します。`--project` を省略した場合、register は登録簿を持つ全 project を対象にします。ただし、今の作業ツリーに `project_register_path` のフォルダがない project は、register 段の省略を理由とともに 1 行で表示して続行します（`--only register`・`--dry-run`・`--skip-fresh` でも同様）。`--project <id>` を明示した場合は、フォルダがなければ `register scaffold` を案内し、終了コード 1 で停止します。`--only` で選んだ区分では、その段だけを実行し、前提となる生成物を自動生成しません。失敗すると後続の段を止め、終了コード 1 を返します。

| `--only` の区分 | 生成内容                                     | 固有オプション                                                                       |
| --------------- | -------------------------------------------- | ------------------------------------------------------------------------------------ |
| `catalog`       | カタログの Markdown ビュー                   | なし                                                                                 |
| `schedule`      | strategy から track YAML と milestone を生成 | `--track <track>`（必須）、`--force`（既存 track の上書き）                          |
| `register`      | 登録簿の一覧・派生ビュー                     | `--register-scope register\|controls\|all`（既定 `all`）                             |
| `dashboard`     | dashboard・未作成カタログの一覧              | なし                                                                                 |
| `yaml-pages`    | YAML の表示ページ                            | `--root <path>`（既定 `docs`）                                                       |
| `index`         | 文書 ID インデックス                         | `--root <path>`（既定 `docs`）、`--output <path>`（既定 `.specdojo/doc-index.json`） |
| `exec`          | `exec refresh` による実行状態の再計算        | なし                                                                                 |

YAML の表示ページの見出し・表の列・注記は、設定の `output_locale` で選んだ言語で書きます（[[specdojo:specdojo-config-reference|SpecDojo設定リファレンス]]）。

schedule は track の明示と上書きの判断が必要なため、一括 `build` に含めません。`specdojo build --only schedule --project prj-0001 --track launch --force` で生成し、実行状態も更新する場合は続けて `exec refresh` を実行します。

`--dry-run` は全区分で子コマンドの実行予定だけを表示し、ファイルを書き込みません。固有オプションは対応する `--only` と組み合わせます。旧 `build --scope <区分>` と `--scope all` は非推奨です。この版では受け付け、標準エラーに置き換え例を出します。`--scope <区分>` は `--only <区分>` に置き換え、`--scope all` は指定を省いてください。`--only` と `--scope` は併用できません。

`build --skip-fresh` は既定の段のうち、前回 `--skip-fresh` で成功した時から入力が変わった段だけを実行します。`docs:dev` の前段の `specdojo-docs-site generate --skip-if-fresh` が使います。段ごとの入力ファイルのパス・サイズ・更新時刻、CLI の実装、`.specdojo/` の設定、`SPECDOJO_*` 環境変数、依存する前段の判定から鍵を作り、`node_modules/.cache/specdojo/build-steps.json` に記録した鍵と比べます。`generated/` の生成物は入力に数えません。exec・register・dashboard は日付が変わっても作り直します。記録した出力が欠けた段、依存する前段を作り直す段、`repos` があり入力を repo の中で数えられない場合は作り直します。既定の段は `external_projects` の別リポジトリを読まないため、`external_projects` があっても判定します。`--only` とは併用できません。`--skip-fresh` を付けない `build` は従来どおり全段を実行します。

### 5.2. build --only dashboard

`build --only dashboard --project <id>` は `execution/generated/dashboard.md` と未作成カタログの一覧を再生成します。ダッシュボードは人の対応が要るもの（review、判断待ち、waiting、human タスク。表は種別・項目・内容・次にすることの列で、内容は登録簿の項目では個票のタイトル、schedule の task では対象の文書の名前を、task 定義の成果物名、成果物カタログのファイル名、`local_id` の順に選び、どれもなければ task 名、`-` とする。task 名は「次にすること」と重なるときは出さない）、おすすめの登録項目（先行項目充足済み上位 10 件）、実行中の epic（開始日・終了日・稼働日数、段ごとの進捗と次に流せるタスク）を先頭に表示し、終わった epic（開始日・終了日・稼働日数一覧）、routine 定義一覧、Grade 全体表、全体の集計（Schedule 進捗・登録簿集計）を `::: details` で折りたたみ表示します。各項目には文書サイトで開ける相対リンクを付与し、項目がない章は「ありません」を表示します。登録簿を読めないときは「ありません」の代わりに理由を、読めない個票があるときは件数とファイル名を、登録簿を使う章に表示します。Grade の章は、採点の後に本文が変わった結果を verdict 別件数に含めず、別に数えて表に印を付けます。型の置き場（`docs/<locale>/specdojo/` の `rulebooks`・`recipes`・`samples`・`templates`）にある、いま `status: deprecated` の文書（YAML を含む）の結果は、採点の `target` に関係なく、verdict 別件数・要再確認・点の低い 5 件・全体の表に含めず、外した件数だけを表示します。読めない採点結果は、件数・ファイル名・理由を表示します。設定の `output_locale` を `en` にすると、見出し・表の列・説明の文を英語で書きます（[[specdojo:specdojo-config-reference|SpecDojo設定リファレンス]]）。

### 5.3. watch

watch の `--scope` は `exec`、`catalog`、`register`、`index`、`all` を指定します。

### 5.4. 内部互換用の build 入口

`index build`・`catalog build`・`schedule build`・`register build`・`dashboard build`・`yaml-pages build` は、hook・job・routine・watch・runner と既存スクリプト用に引数・動作を維持します。ヘルプのコマンド一覧には表示せず、利用者は `build --only <区分>` を使います。内部入口の `--help` は引き続き表示できます。`register build --scope <scope>` は `build --only register --register-scope <scope>` に対応します。内部入口の `--dry-run` は従来どおりで、root の `build --dry-run` の実行予定表示とは異なります。

## 6. trace

### 6.1. trace specs

`trace specs` は、仕様の文書の frontmatter の `relations.satisfies` と、本文に書いた要求の項目 ID（`@req:<要求文書ID>:<項目ID>`）、要求文書、生成の設定から、要求→仕様のトレース（`trc-requirements-to-specs`）の全体を生成します。手で書く章はなく、出力先の前の版は結果に影響しません。生成する文書の章と列、対応の書き方は `trc-requirements-to-specs-rulebook` に従います。

```bash
npx specdojo trace specs --config docs/ja/specs/trace/trc-requirements-to-specs.yaml
npx specdojo trace specs --config docs/ja/specs/trace/trc-requirements-to-specs.yaml --check
```

| オプション          | 用途                                                                                              |
| ------------------- | ------------------------------------------------------------------------------------------------- |
| `--config <path>`   | 生成の設定（YAML）。設定の中のパスは、現在のディレクトリからの相対パスで書く                      |
| `--check`           | 書き込まず、生成した結果が既存の文書と違えば `outdated` と示して終了コード 1 にする               |
| `--fail-on <kinds>` | 終了コード 1 にする検査の種別をカンマで並べる。既定は `unknown-id,unsatisfied`、`none` で止めない |

設定は次の形で書きます。`requirements` の項目は `test-docs generate` の旧形式の設定と同じです（`path`・`item_pattern`・`items`・`population`・`id`）。`trc-requirements-to-specs-sample` は、この例から生成した文書です（frontmatter の `id` だけが違います）。

`out` は、プロジェクト直下の `controls/generated/traceability/` を推奨します。ここに置く対応表はプロジェクト固有の文書のため、`id` に `<project-id>:` を付けた値を書きます（例ではコメントにしています）。出力先は `out` で変えられます。設定のファイルは手で書くため、例では `generated/` の外に置いています。

```yaml
requirements:
  - path: docs/ja/specs/req-2026-r1.md
    items: [REQ-001, REQ-002, REQ-003, REQ-004]
specs:
  - path: docs/ja/specs/sales/
    id_pattern: "^(sf|bes|ifx)-"
  - docs/ja/specs/common/bes-audit-log.md
out: docs/ja/projects/prj-0001/controls/generated/traceability/trc-requirements-to-specs.md
# id: prj-0001:trc-requirements-to-specs
title: 駄菓子屋きぬや 要求と仕様の対応（初期リリース）
status: draft
purpose: |
  初期リリースで扱う会計・在庫・値引き・監査の要求と、それを充足する仕様の対応を示す。仕様レビューで要求漏れと仕様漏れを見つけ、要求や仕様を変えるときに影響する相手を確かめるために使う。

  仕様がない要求を残したまま作り始めると、店主不在の店番で会計や在庫の記録が食い違っても気づけず、店主の記憶に頼る運用へ戻ってしまう。
out_of_scope:
  - target: 次期リリースの要求（仕入れ改善と分析）
    reason: 初期リリースの範囲確認に使わず、要求もまだ固まっていないため
  - target: つけ管理の要求
    reason: つけ販売・精算の仕様と合わせて、分冊 `trc-requirements-to-specs-credit` で扱うため
  - target: 非機能要求の数値目標（`nfr-*`）
    reason: 母集団の `req-2026-r1` は機能要求だけを持ち、数値目標の充足は各 `nfr-*` で扱うため
context:
  生成元の版: "`main` の `7c41e9d`"
```

| 項目                 | 内容                                                                                                         |
| -------------------- | ------------------------------------------------------------------------------------------------------------ |
| `specs[]`            | 仕様の文書のファイル、またはその下の `*.md` を再帰的に読むディレクトリ。`specdojo.id` のない文書は読まない   |
| `specs[].id_pattern` | 仕様とする文書の id（名前空間を除いた部分）の正規表現                                                        |
| `out`                | 出力先。要求文書と出力先は仕様の抽出から除く                                                                 |
| `id`・`title`        | 出力する文書の id と H1。既定は `trc-requirements-to-specs` と `トレーサビリティ（要求→仕様）`               |
| `status`             | frontmatter の `status`（`draft`・`ready`・`deprecated`）。既定は `draft`                                    |
| `purpose`            | 「目的と適用範囲」に書く目的（Markdown）。書かなければ、要求文書と仕様の抽出範囲から定型の文を作る           |
| `out_of_scope[]`     | 「目的と適用範囲」に書く対象外の範囲（`target`）と理由（`reason`）。どちらも必須。母集団と抽出範囲は変えない |
| `based_on`           | frontmatter の `based_on` に足す ID。母集団の要求文書と、対応した仕様は自動で入る                            |
| `context`            | 「トレース対象の前提」に足す行（生成元の版など）                                                             |

- 項目に数えるのは、要求文書を `relations.satisfies` で宣言し、本文に `@req:` を書いた組です。項目 ID が ID 参照の形に合う要求文書では、`relations.satisfies` に項目 ID を直接書いた仕様もその項目に数えます。
- 充足状況は、対応仕様がすべて `ready` で、本文に `_UNDECIDED_`・`_TODO_` が残っていなければ `充足` です。「ギャップ」の章には、`充足` でない要求とその理由を出します。
- 出力は prettier で整形します。
- 設定の `output_locale` を `en` にすると、章・表の列・充足状況・ギャップの文・`title` の既定・検査の表示を英語で書きます（[[specdojo:specdojo-config-reference|SpecDojo設定リファレンス]]）。要求の要約や設定の `purpose` などは訳しません。片方の言語で作った対応表を、もう片方の設定で作り直せます。

出力先に、以前の形で手で書いた章（「目的と適用範囲」「ギャップと対応方針」「変更履歴と更新ルール」。`_TODO_` の仮置きだけの章は除く）が残っていると、書き込まずに終了コード 2 で止まり、残っている章と移す先を標準エラー出力に示します。`--check` でも同じです。次の順に移します。

1. 目的は設定の `purpose`、対象外とその理由は `out_of_scope` に書きます。`draft` 以外の `status` を残すなら、設定の `status` に書きます。
2. 対応方針（直し方・担当・期限）は登録簿の項目に書きます。変更履歴は Git に残るため移しません。
3. 前の文書から、示された章を消して流し直します。

| 種別                  | 検出するもの                                                          | 既定で止める |
| --------------------- | --------------------------------------------------------------------- | ------------ |
| `unknown-id`          | 存在しない要求文書・項目を指す `relations.satisfies` と本文の `@req:` | ○            |
| `unsatisfied`         | 対応する仕様が 1 件もない母集団の要求項目（仕様の無い要求）           | ○            |
| `out-of-population`   | 存在するが母集団外の要求項目を指す仕様                                | -            |
| `undeclared-relation` | 本文の `@req:` の要求文書が `relations.satisfies` にない（数えない）  | -            |
| `document-only`       | 要求文書を宣言したが、本文にその文書の項目 ID を書いていない仕様      | -            |
| `unmapped-spec`       | どの母集団の要求項目にも対応しない仕様                                | -            |

### 6.2. trace stale / trace confirm

成果物カタログの `evidence_refs` で実装を根拠にした文書について、照らした版の記録（baseline）と今の実装を比べ、根拠が変わった文書を一覧にします。`evidence_refs` と `symbol` の書き方は `dct-rulebook` に従います。

```bash
npx specdojo trace stale
npx specdojo trace stale --json
npx specdojo trace confirm docs/ja/product/040-system-design/sysd-job-execution.md --by naoji --reason "変わったのはログの文言だけで、設計の記述に影響しない"
```

baseline は文書の grade の結果（`<execution_path>/grade/results/` の YAML）の `evidence_baseline` に持ちます。照らした時点の判定と同じ場所に置き、文書ごとのファイルを増やさないためです。

| 項目           | 内容                                                                                               |
| -------------- | -------------------------------------------------------------------------------------------------- |
| `recorded_at`  | 照らした時刻                                                                                       |
| `method`       | `grade`（grade の `pass`）か `confirm`（人の確認）                                                 |
| `run_id`・`by` | grade の run id と評価者、または確認した人                                                         |
| `reason`       | 文書を直さなくてよい理由（`confirm` で必須）                                                       |
| `content_hash` | 照らしたときの文書の `content_hash`                                                                |
| `refs[]`       | `evidence_refs` ごとの `path`・`symbol` と根拠のハッシュ（`<repo>:<path>` はそのリポジトリで取る） |

- grade が `pass` を出すと、その時点の根拠で baseline を記録します。`pass` 以外では前の baseline を残します。根拠のリポジトリが手元に無いときは警告を出して前の baseline を残し、grade の結果は書きます。
- `trace confirm <path>` は、根拠が変わっても文書を直さなくてよいと人が判断したときに、理由と確認した人を残して baseline を今の根拠で更新します。`<path>` はカタログの `path`（宣言したリポジトリの文書は `<repo>:<path>`）です。grade の結果が無い文書は、先に grade します。
- 根拠のハッシュは、`symbol` があればその宣言だけ、TypeScript・JavaScript のファイルは構文木、ディレクトリは配下のファイルごと、それ以外のファイルは全体（改行を LF にそろえる）から取ります。構文木で比べるため、空白・改行・コメント・引用符・末尾のカンマ・セミコロン・余分な括弧の違いだけでは一覧に出ません。
- ディレクトリの根拠から `dist` などの生成物の置き場を除くには、設定の `evidence.exclude` に書きます（[[specdojo:specdojo-config-reference|SpecDojo設定リファレンス]] の「`evidence` のキー」）。

`evidence.exclude` を足す・変えると、除く範囲が変わったディレクトリの根拠はハッシュが変わり、実装が同じでも一覧に出ます。次の順に baseline を取り直します。

1. 設定を変える前に `trace stale` を流し、すでに一覧にある文書を照らし直して片付けます。変えた後では、実装の変更によるものと見分けられません。
2. 設定を変え、`trace stale` をもう一度流します。新しく一覧に出た文書が、設定で変わった分です。
3. その文書ごとに、設定の変更を理由に `trace confirm <path> --reason <text> --by <name>` を流します。文書も直すときは、直して grade します。

`trace stale` の出力は、文書ごとに次を示します。

- 変わった根拠（`changed`）、baseline の後にカタログへ足した根拠（`added`）、カタログから外した根拠（`removed`）を、ファイルと `symbol` で示します。
- baseline の時刻と手段、その後に根拠のファイルを変えた commit（根拠のリポジトリの `git log --since`）を示します。commit はファイルの単位で、`symbol` に関係しない commit や、`evidence.exclude` で除いた置き場だけを変えた commit も含みます。commit が無ければ、変更が未 commit であることを示します。
- `Summary` の行に、比べた文書（`checked`）、根拠が変わった文書（`stale`）、baseline の無い文書（`no-baseline`）、まだ書かれていない文書（`not-created`）、根拠や文書のリポジトリが手元に無い、または grade の結果が読めず比べられない文書（`unavailable`）、読めないカタログ（`skipped-catalogs`）を数えます。
- 読めないカタログ（YAML が壊れている、`groups` が無い）は、ファイル名と理由を出して残りのカタログを照らし、終了コード 1 で終わります。読めない grade の結果は、その文書だけを `unavailable` として理由とともに出し、残りを照らします。

| オプション        | 用途                                                                                                      |
| ----------------- | --------------------------------------------------------------------------------------------------------- |
| `--project <id>`  | 対象の project（既定は `SPECDOJO_PROJECT`、今のブランチの名前、`current_project`、`projects` の先頭の順） |
| `--json`          | 一覧を JSON で出す（baseline の無い文書の一覧を含む）                                                     |
| `--verbose`       | baseline の無い文書も一覧にする                                                                           |
| `--fail-on-stale` | 根拠が変わった文書があれば終了コード 1 にする                                                             |
| `--report`        | 一覧を朝報告として `<execution_path>/reports/trace-stale/trace-stale-<時刻>.md` にも書く                  |

朝報告と、読めないカタログの行は、設定の `output_locale` で選んだ言語で書きます。画面の一覧のほかの行と、JSON の項目名は、どの設定でも同じです。

`trace confirm` は `--reason <text>`（理由）と `--by <name>`（確認した人）が必須です。`--project <id>` も使えます。

### 6.3. trace touched

変更が `status: ready` の文書の根拠（`evidence_refs` のファイルと `symbol`）に触れるとき、どの文書の根拠かを警告します。commit の hook と CI から呼び、警告だけでは止めません。終了コード 1 になるのは、読めないカタログがあるときと、コマンドが失敗したときだけです。

```bash
npx specdojo trace touched --staged
npx specdojo trace touched --base origin/project/prj-0001/develop --format github
```

- `--staged` は index と `HEAD` を、`--base <rev>` は `<rev>` と `HEAD` の merge base と `HEAD` を比べます。どちらか 1 つを指定します。
- 比べ方は `trace stale` の根拠のハッシュと同じです。整形だけの変更や、`symbol` の宣言に届かない変更、`evidence.exclude` で除いた置き場の変更は警告しません。ファイルを消した変更は警告します。
- 対象は、実行したリポジトリにある根拠だけです。宣言したリポジトリ（`<repo>:<path>`）の根拠は、そのリポジトリで実行したときに確かめます。
- 確かめられなかったものは、名前と理由を出し、最後の行の `skipped` に数えます。読めないカタログ、メタ情報が読めない文書、根拠を解決できない文書、リポジトリが手元に無い文書が当たります。まだ書かれていない文書と、メタ情報の無い文書は数えません。
- `--format github` は GitHub Actions の注記（`::warning file=...::`）を変更したファイルごとに出します。確かめられなかったものがあれば、その件数の注記を 1 つ足します。`--json` は結果を JSON で出します。

警告が出たら、文書を読み、次のどちらかで記録を更新します。

1. 文書を直す必要があれば、直して grade します。grade の `pass` で baseline が今の根拠に更新されます。
2. 直さなくてよければ、commit の後に `trace confirm <path> --reason <text> --by <name>` で理由を残します。

記録を更新するまで、その文書は `trace stale` の一覧（dashboard の「Grade」の小節と朝報告）に残ります。

## 7. test-docs

`test-docs`（experimental）は、人が書く契約一覧（`cbt-contracts`）と導通テストの道筋の表（`cbt-smoke`）を、テストの収集一覧・実行レポートと突き合わせ、CI の派生レポートを作ります。対象の型は [[specdojo:cbt-policy-rulebook|テスト方針（Contract-Based Testing）作成ルール]] から辿れます。

| コマンド   | 役割                                                             | 流す時                             |
| ---------- | ---------------------------------------------------------------- | ---------------------------------- |
| `collect`  | 流すべきテストの一覧（収集一覧）を、道具によらない JSON に集める | テストの前。テストと同じ commit で |
| `stamp`    | レポートごとに、何をどこで流したか（実行の記録）を JSON に残す   | テストの直後。失敗したときも       |
| `generate` | 契約・道筋・要求と収集一覧・結果を突き合わせ、レポートを書く     | すべての記録がそろった後           |

### 7.1. test-docs generate

```bash
npx specdojo test-docs generate --config test-docs.yaml --commit "$(git rev-parse HEAD)"
npx specdojo test-docs generate --config test-docs.yaml --check
```

| オプション          | 用途                                                                                           |
| ------------------- | ---------------------------------------------------------------------------------------------- |
| `--config <path>`   | 設定（YAML）。設定の中のパスは、現在のディレクトリからの相対パスで書く                         |
| `--commit <sha>`    | 収集一覧とすべての実行の記録が、この commit（省略しない形）のものであることを確かめる          |
| `--check`           | 書き込まず、作り直した内容と今の出力を比べる。違えば `outdated` と示す                         |
| `--fail-on <kinds>` | 終了コード 1 にする診断の種別をカンマで並べる。既定は下の表のとおり。`none` で診断では止めない |

設定は、最上位に `kind: cbt-report` を書きます。`kind` のない設定は、非推奨の旧形式として扱います（「旧形式の設定（非推奨）」）。

```yaml
kind: cbt-report
version: 1
contracts: docs/ja/product/cbt-contracts.md
smoke: docs/ja/product/cbt-smoke.md
documents: [docs/ja/product/]
requirements:
  - path: docs/ja/product/bac-checkout.md
test_files: ["tests/**/*.test.ts"]
inventories:
  - path: reports/inventory/vitest.json
suites:
  - name: own
    stage: 自分の契約のテスト
    environments: [ci]
    runs: reports/own/
  - name: scenario-release
    stage: シナリオの契約のテスト
    frequency: リリース前
    in_scope: false
  - name: consistency
    stage: 契約の整合
    evidence: external
  - name: smoke
    stage: 導通テスト
    environments: [store]
    runs: reports/smoke/
manual_records: records/manual-tests/
internal_tests: tests/internal/
out_dir: reports/cbt/
```

| 項目                       | 内容                                                                                                                                                                         |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `contracts`・`smoke`       | 契約一覧と導通テストの文書。`smoke` は、段が `導通テスト` の `suites` がなければ省ける                                                                                       |
| `documents`                | 正本の文書 ID が存在するかを調べる範囲（ファイルかディレクトリ）                                                                                                             |
| `requirements`             | 要求文書。`path` のほかに `id`（tag に書く短縮 ID）と `item_pattern`（項目 ID の形の正規表現。`SAC-PERF-01` のような形で要る）を書ける。母集団は契約一覧の「概要」の表に書く |
| `test_files`               | 全テストの範囲（glob）。合うのに収集一覧にないファイルを見つける                                                                                                             |
| `inventories`              | `collect` が書いた収集一覧                                                                                                                                                   |
| `suites[].stage`           | 契約一覧の「段」の括弧の前。括弧の中は `frequency` に書く。段と頻度が同じ `suites` は 1 つだけ置ける                                                                         |
| `suites[].environments`    | 結果をそろえる環境。1 つでも記録がなければ検査不能にする                                                                                                                     |
| `suites[].runs`            | `stamp` が書いた実行の記録を読むディレクトリ                                                                                                                                 |
| `suites[].in_scope: false` | この run で流さない段。行は「この run の対象外」と示す                                                                                                                       |
| `suites[].evidence`        | 型検査など、テストでない検査で確かめる段は `external` と書く。行は「別の検査」と示す                                                                                         |
| `manual_records`           | 人が行うテストの記録の置き場。ここを置き場とする契約の行は、記録のファイル 1 つを指す                                                                                        |
| `internal_tests`           | 照合の外に置く、内部の部品のテストの置き場                                                                                                                                   |
| `out_dir`                  | 出力先。Git で管理しない（`.gitignore` に入れる）                                                                                                                            |

`out_dir` に次の 2 ファイルを書きます。同じ名前で、このコマンドの出力でないファイルがあれば、上書きせずに検査不能とします。

- `cbt-report.json`: 正の出力。形は `docs/specdojo/schemas/v1/cbt-report.schema.yaml` を正本とします。
- `cbt-report.md`: JSON の内容だけから描いた表示です。
- 生成日時・絶対パス・失敗の文面は入れません。テスト名は収集一覧のとおりに載るため、表駆動のテストの名前には、出してはならない値を入れないでください。

標準出力には、診断に続けて次の 3 行を示します。検査の成否とテストの結果は別のもので、テストの失敗は終了コードを変えません。

```text
output: unchanged (reports/cbt/cbt-report.json, reports/cbt/cbt-report.md)
check: pass (errors 0, warnings 1)
results: passed 12, failed 1, skipped 0, flaky 0, retry_unknown 0, not_run 0
```

| 終了コード | 意味                                                                                       |
| ---------- | ------------------------------------------------------------------------------------------ |
| 0          | 検査に通った。テストの結果に失敗があっても 0                                               |
| 1          | `--fail-on` の種別に当たる診断がある、または `--check` で出力が古い                        |
| 2          | 検査不能（設定・表・入力の誤り、記録や分割の不足、commit や SHA-256 の違い）。何も書かない |

結果は、契約と道筋の行の、テストと環境の組ごとに示します。

| 結果            | 意味                                                                               |
| --------------- | ---------------------------------------------------------------------------------- |
| `passed`        | 1 回で通った                                                                       |
| `failed`        | 失敗した                                                                           |
| `skipped`       | 飛ばした                                                                           |
| `flaky`         | 道具の再実行か、CI のやり直しで通った。前の回の失敗は消さない                      |
| `retry_unknown` | 通ったが、収集一覧の `retry` が 1 以上で、JUnit XML からは再実行の有無が分からない |
| `not_run`       | 収集一覧にあるが、レポートに結果がない                                             |

- 行の `all_passed` は、正本が確定し、テストが 1 件以上あり、対象のすべての環境で `passed` のときだけ真です。関門の合否は、この値だけでなくテスト方針の条件で決めます。
- 同じファイルに、テストに結べない失敗（ファイルや `beforeAll`・`afterAll` の失敗など）があれば、テストがすべて通っていても `all_passed` を偽にし、`unbound_failure_files` にファイルを示します。
- 人が行うテストの記録は「記録あり」「記録なし」だけを示します。記録の中の合否は読まず（JSON の `result_read` は常に `false`）、合格に数えません。
- 件数には、どの行にも結ばれないテスト（`internal_tests` のテストなど）は入りません。

診断の種別は次のとおりです。

| 種別                   | 検出するもの                                                                          | 既定で失敗 |
| ---------------------- | ------------------------------------------------------------------------------------- | ---------- |
| `unknown-source`       | 契約の正本の文書 ID が `documents` にない（正本が `_UNDECIDED_` の行を除く）          | ○          |
| `unknown-id`           | 書式に合わない、または存在しない要求を指す tag・正本                                  | ○          |
| `contract-untested`    | 収集一覧にテストがない契約、記録がない人が確かめる契約                                | ○          |
| `journey-untested`     | 収集一覧にテストがない道筋                                                            | ○          |
| `unlisted-test`        | 照合先の表にない `describe`、`describe` の外のテスト、どの行も指さない記録            | ○          |
| `misplaced-test`       | `describe` は表にあるが、置き場が違うテスト                                           | ○          |
| `ambiguous-contract`   | 複数の行に当たる対応                                                                  | ○          |
| `journey-name-missing` | 最上位の `describe` の名前がない道筋の行                                              | ○          |
| `no-suite`             | 段と頻度がどの `suites` にも合わない行                                                | ○          |
| `duplicate-test`       | 同じファイル・project に、同じ名前のテストが 2 件以上ある                             | ○          |
| `duplicate-result`     | 同じ回・環境で、同じテストの結果が 2 つある                                           | ○          |
| `uncollected-file`     | `test_files` に合うが、収集一覧にないファイル                                         | ○          |
| `uncollected-test`     | レポートにあるが、収集一覧にないテスト（`beforeAll` などの失敗を含む）                | ○          |
| `missing-attempt`      | 同じ CI の run で、後の回の記録があるのに前の回の記録がない                           | ○          |
| `run-error`            | Playwright のレポート全体の `errors`、vitest の捕まえられなかった誤り。文面は出さない | ○          |
| `requirement-untested` | 母集団の要求に、シナリオの契約の行も tag を持つテストもない                           | ○          |
| `req-tag-misplaced`    | シナリオの契約でないテストに付いた要求の tag                                          | ○          |
| `req-tag-mismatch`     | tag の要求が、結んだ契約の行の正本と違う                                              | -          |
| `out-of-population`    | 存在するが母集団の外の要求を指す tag                                                  | -          |
| `undecided-source`     | 正本が `_UNDECIDED_` の行                                                             | -          |
| `requirement-unlisted` | 母集団の表に、母集団とも外すとも書かれていない要求の項目                              | -          |

- 入れ子の置き場（`tests/a/` と `tests/a/b/`）に同じ契約名の行があると、両方に当たるテストは `ambiguous-contract` になり、どちらの行にも結びません。内側の行にほかのテストがなければ、`contract-untested` も出ます。
- 道筋の行は、`frequency` のない `導通テスト` の `suites` とだけ結びます。
- `--check` は `--fail-on` の値と、文書のあるリポジトリの commit も比べます。出力を作ったときと同じ引数で、同じ版に対して流します。

#### 7.1.1. 出力の言語と、入力の表の名前

設定の `output_locale` を `en` にすると、`cbt-report.md` の見出し・表の列・説明の文と、診断やエラーに出る節・列・値の名前を英語で書きます（[[specdojo:specdojo-config-reference|SpecDojo設定リファレンス]]）。契約名・テスト名・要求の要約などは訳しません。

契約一覧と道筋の表は、`output_locale` の値によらず、次のどちらの名前でも読みます。決まった段の名前は、設定ファイルの `suites[].stage` と契約一覧で言語が違っていても同じ段とみなします。ほかの段の名前と `frequency` は、書いたとおりに比べます。

| 種類                 | 日本語                                                                         | 英語                                                                                                     |
| -------------------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| 節                   | `概要`・`契約一覧`・`道筋`                                                     | `Overview`・`Contract list`・`Journeys`                                                                  |
| 母集団の表の列       | `要求の文書`・`項目`・`扱い`・`理由`                                           | `Requirement document`・`Items`・`Treatment`・`Reason`                                                   |
| 「扱い」の値         | `母集団`・`外す`                                                               | `Population`・`Excluded`                                                                                 |
| 「項目」の値         | `すべて`、またはコードスパンを `、` で区切る                                   | `All`、またはコードスパンを `,` で区切る                                                                 |
| 契約一覧の列         | `契約`・`自分か相手か`・`階層`・`正本`・`確かめること`・`段`・`テストの置き場` | `Contract`・`Own or counterpart`・`Layer`・`Source of truth`・`What to verify`・`Stage`・`Test location` |
| 「自分か相手か」の値 | `自分`・`相手`                                                                 | `Own`・`Counterpart`                                                                                     |
| 「階層」の値         | `構文`・`振る舞い`・`同期`・`サービスの品質`                                   | `Syntax`・`Behavior`・`Synchronization`・`Quality of service`                                            |
| 決まった段           | `導通テスト`・`シナリオの契約のテスト`                                         | `Smoke tests`・`Scenario contract tests`                                                                 |
| 道筋の表の列         | `道筋`・`通る部品と相手`・`観測点`・`根拠の契約`・`テストの置き場`             | `Journey`・`Components and counterparts`・`Observation points`・`Supporting contracts`・`Test location`  |

`cbt-report.json` のキーと結果・状態・診断の種別の値は、どの設定でも同じです。`side`・`layer`・`stage` には、契約一覧と設定ファイルに書いたとおりの言語の値が入ります。結ぶ `suites` のない道筋の `stage` と診断の `message` は、`output_locale` の言語で書きます。

### 7.2. test-docs collect

```bash
npx specdojo test-docs collect --tool vitest --output reports/inventory/vitest.json
npx playwright test --list --forbid-only --reporter=json > reports/playwright-list.json
npx specdojo test-docs collect --tool playwright --input reports/playwright-list.json \
  --output reports/inventory/playwright.json
```

| オプション               | 用途                                                                             |
| ------------------------ | -------------------------------------------------------------------------------- |
| `--tool <tool>`          | `vitest` か `playwright`。ほかの道具は、同じ形の JSON を自分で作る               |
| `--output <path>`        | 収集一覧の書き出し先。形は `docs/specdojo/schemas/v1/test-inventory.schema.yaml` |
| `--input <path>`         | Playwright の一覧の JSON（`playwright` のときだけ）                              |
| `--vitest-config <path>` | 既定でない vitest の設定（`vitest` のときだけ）                                  |

すべてのテストを集めます。絞り込み・分割・`.only`・読み込みの失敗があるとき、1 件も集まらないときは、終了コード 2 で止まり、何も書きません。

- vitest: テストは流しませんが、テストのファイル・setup・globalSetup を読み込みます。読み込むだけで外へ接続する処理を、そこに置かないでください。
- vitest で要求の tag を使うには、設定の `test.tags` に `{ name: "@req:bac-checkout:BAC-01" }` の形で、使う tag をすべて宣言します。宣言のない tag は、vitest の既定（`strictTags`）でエラーになります。
- Playwright: `--forbid-only` が必ず要ります。一覧の JSON には `test.only` の印が残らないため、付いていない出力は受け付けません。
- Playwright の一覧には commit が残りません。一覧の作成と `collect` は、同じ commit で続けて流します。
- 見分けられないもの: Playwright の設定ファイルに 1 つの正規表現で書いた `grep` と、`test.describe.configure` で変えた `retries` は、一覧の JSON に残りません。使わないでください。
- 再実行の回数は、設定ファイルの値だけを使います。`vitest run --retry=2` や `playwright test --retries=2` のようにコマンドの引数で上書きすると、収集一覧に残らず、再実行で通ったテストが `passed` に見えます。vitest は `retry` を 0 にすると `retry_unknown` が出ません。
- 収集一覧・レポート・実行の記録・`out_dir` は `.gitignore` に入れます。commit していないファイルがあると `dirty` が真になり、`generate` が検査不能にします。

### 7.3. test-docs stamp

```bash
npx specdojo test-docs stamp --suite own --environment ci \
  --report reports/own/junit-1.xml --format junit --started-at "$started" \
  --run-id "$GITHUB_RUN_ID" --attempt "$GITHUB_RUN_ATTEMPT" --output reports/own/run-1.json
```

| オプション                     | 用途                                                                                                                                        |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `--suite`・`--environment`     | 設定の `suites` の名前と環境                                                                                                                |
| `--report`・`--format`         | レポートと形式。vitest は `junit`、Playwright は `playwright`（JSON レポーター）                                                            |
| `--run-id`・`--attempt`        | CI の run と、やり直しの回（1 から）                                                                                                        |
| `--shard <index/total>`        | テストを分割したとき（`2/4` など）                                                                                                          |
| `--started-at <date-time>`     | 開始日時。JUnit XML には残らないため `junit` で必須。Playwright はレポートから読む                                                          |
| `--deployed-version <version>` | 導通テストで配置した版。`導通テスト` の段で必須。タグなら、指す commit が今の commit と同じことを確かめる。タグでなければ `--commit` も渡す |
| `--path-prefix <path>`         | レポートのファイルのパスを、リポジトリの根からの相対にする接頭辞。省くと自動で決める                                                        |
| `--output <path>`              | 実行の記録の書き出し先。既にあるファイルには書かない。形は `docs/specdojo/schemas/v1/test-run.schema.yaml`                                  |

- テストが失敗しても流します。記録とレポートは、回と分割ごとに別のファイルに残します。前の回の記録がないと `missing-attempt` になります。
- 記録は、レポートを記録からの相対パスで指します。移すときは一緒に移します。
- 分割したテストは、やり直しの回ごとにすべての分割の記録が要ります。失敗した分割だけをやり直すと検査不能になるため、すべての分割をやり直します。
- vitest で同じテストを複数の project で流すときは、JUnit のレポーターに `suiteNameTemplate: "{displayName}"` を設定します。JUnit XML に project が残らないためです。

### 7.4. CI の手順の例

GitHub Actions の例です。テストのジョブが収集・実行・記録を行い、レポートのジョブが前の回の成果物も集めて生成します。成果物の名前に回を入れると、やり直しても前の回が残ります。

```yaml
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npm ci
      - run: npx specdojo test-docs collect --tool vitest --output reports/inventory/vitest.json
      - name: 自分の契約のテスト
        run: |
          base="reports/own/$GITHUB_RUN_ATTEMPT"
          started=$(date -u +%Y-%m-%dT%H:%M:%SZ)
          status=0
          npx vitest run tests/own/ --reporter=junit --outputFile="$base/junit.xml" || status=$?
          npx specdojo test-docs stamp --suite own --environment ci \
            --report "$base/junit.xml" --format junit --started-at "$started" \
            --run-id "$GITHUB_RUN_ID" --attempt "$GITHUB_RUN_ATTEMPT" --output "$base/run.json"
          exit "$status"
      - uses: actions/upload-artifact@v4
        if: ${{ !cancelled() }}
        with:
          name: test-results-${{ github.run_attempt }}
          path: reports/
  report:
    needs: test
    if: ${{ !cancelled() }}
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npm ci
      - uses: actions/download-artifact@v4
        with:
          pattern: test-results-*
          merge-multiple: true
          path: reports/
      - run: npx specdojo test-docs generate --config test-docs.yaml --commit "$(git rev-parse HEAD)"
      - uses: actions/upload-artifact@v4
        if: ${{ !cancelled() }}
        with:
          name: cbt-report-${{ github.run_attempt }}
          path: reports/cbt/
```

- 成果物の残し方: 通常の run は CI の既定の保存期間のままにします。リリースに使った run だけ、派生レポート・元のレポート・収集一覧・実行の記録を、配置の記録と同じ場所へ残します。
- 夜間やリリース前だけ流すテストは、commit ごとのレポートに合わせず、run ごとに別のレポートにします。設定のファイルも run の種類ごとに分け、流さない段を `in_scope: false` と書きます。別の時点の結果を 1 つの合否に見せないためです。

### 7.5. 旧形式の設定（非推奨）

`kind` のない設定では、テストのレポート（JUnit XML・Playwright の JSON レポーター）と、テストコードの tag・annotation から、テストの対象別の文書（`<level>-<term>`。例: `atc-cash-sale`）とトレースの表（`trc-requirements-to-tests`）を生成します。生成する文書の章と列は、各段の rulebook（`atc-rulebook` など）と `trc-requirements-to-tests-rulebook` に従います。

これらの rulebook が非推奨（`status: deprecated`）になったため、旧形式の設定も非推奨です。生成のたびに標準エラーへ案内を出します。出力・診断・終了コード（設定の誤りも 1）は変わりません。0.21.0 以降の版で外す予定です。生成した文書に手で書いたケースと対応方針は自動で移しも消しもしないため、必要なものは人が移してください。

```bash
npx specdojo test-docs generate --config test-docs.yaml
npx specdojo test-docs generate --config test-docs.yaml --check
npx specdojo test-docs generate --config test-docs.yaml --fail-on unknown-id
```

| オプション          | 用途                                                                                               |
| ------------------- | -------------------------------------------------------------------------------------------------- |
| `--config <path>`   | 生成の設定（YAML）。設定の中のパスは、現在のディレクトリからの相対パスで書く                       |
| `--check`           | 書き込まず、生成した結果が既存の文書と違えば `outdated` と示して終了コード 1 にする（CI での確認） |
| `--fail-on <kinds>` | 終了コード 1 にする検査の種別をカンマで並べる。既定は `unknown-id,untested`、`none` で止めない     |

設定は次の形で書きます。`catalogs` は段（`level`）ごとに 1 つ置きます。

```yaml
requirements:
  - path: docs/ja/projects/prj-0001/bac-cash-sale.md
  - path: docs/ja/projects/prj-0001/prj-success-criteria-and-acceptance-criteria.md
    items: [SC-01, AC-01, AC-02]
catalogs:
  - level: atc
    index: docs/ja/projects/prj-0001/atc-index.md
    out_dir: docs/ja/projects/prj-0001/atc
    based_on: [tsp-index, atc-index]
    reports:
      - path: reports/at/results.json
        format: playwright
        path_prefix: tests/acceptance/
    context:
      リリース候補版: "`v1.0.0-rc2`"
    targets:
      - term: cash-sale
        title: 店頭の現金販売
  - level: utc
    index: docs/ja/projects/prj-0001/utc-index.md
    out_dir: docs/ja/projects/prj-0001/utc
    reports:
      - path: reports/unit/junit.xml
        format: junit
trace:
  out: docs/ja/projects/prj-0001/trc-requirements-to-tests.md
  levels: [atc, stc]
```

| 項目                                  | 内容                                                                                                                                                            |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `requirements[].path`                 | 要求文書。見出しの先頭と表の先頭列にある項目 ID（既定の形は `BAC-01` のような英大文字 2 字以上・ハイフン・数字）を母集団にする                                  |
| `requirements[].item_pattern`         | 項目 ID の形（正規表現）。既定の形で拾えない、または拾いすぎる文書で指定する                                                                                    |
| `requirements[].items`                | 母集団に入れる項目 ID。ほかの項目は存在する要求として扱い、母集団には入れない（母集団外）                                                                       |
| `requirements[].population`           | `false` にすると文書の全項目を母集団外にする                                                                                                                    |
| `requirements[].id`                   | tag に書く要求文書 ID。省くと frontmatter の `id` の名前空間を除いた部分（`specdojo:bac-sample` なら `bac-sample`）                                             |
| `catalogs[].index`                    | カタログ概要（`<level>-index`）。`テストコードの場所` の列を持つ対象の表から、term・概要・確かめる要求項目・根拠仕様を読む                                      |
| `catalogs[].targets`                  | 対象の表の行の上書き（`title`・`id`・`requirements`・`test_paths`）と、表にない対象の追加                                                                       |
| `catalogs[].reports`                  | レポート。`format` は `playwright` か `junit`。`path_prefix` はレポートのファイルパスの前に足す（Playwright の `testDir` からの相対パスをリポジトリ相対にする） |
| `catalogs[].traceable`                | 要求の項目単位で結ぶ段か。既定は `atc`・`stc` だけ `true`（要求・優先度の列と要求の検査を出す）                                                                 |
| `catalogs[].context`・`trace.context` | 「生成の前提」に足す行（版・実施期間・受入確認記録など）                                                                                                        |
| `trace`                               | トレースの表の出力先。`levels` を省くと `traceable` の段を走査する                                                                                              |

- tag の書式の正本は [[specdojo:cbt-test-code-rulebook|テストの実装（Contract-Based Testing）作成ルール]] の「テストの名前と契約」です。tag は `@req:<要求文書ID>:<項目ID>`、優先度は `@p0`・`@p1`・`@p2` と書きます。Playwright は tag と annotation（`type: "req"` の説明に `<要求文書ID>:<項目ID>`）を読みます。JUnit XML は、テスト名に埋め込んだ tag と、`<property name="tags">`・`<property name="req">` を読みます。テスト名の describe との区切りは `›`（Playwright）と `>`（Vitest）です。
- テストは、対象の表の `テストコードの場所` の下にあるファイルの記載順に並べ、同じ観点（最上位の describe）の行を続けます。レポートに結果のないテスト（`playwright test --list --reporter=json` のレポートなど）は `未実行` にします。同じテストの結果が複数あるとき（Playwright の project ごと、複数のレポート）は、1 つでも失敗があれば `failed`、次に `flaky`、`passed`、`skipped` の順で 1 つにまとめ、`未実行` はほかに結果がないときだけにします。流し直しで通ったテストも、前の失敗のレポートを並べると `failed` になります。
- Playwright の知らない `status` と、XML として読めない JUnit の要素は、結果を決められないためエラーにして、文書を書きません（終了コード 1）。
- 手で書く部分は前の版の文書から引き継ぎます。対象別の文書は「自動化しないテストのケース」の章を、トレースの表は「目的と適用範囲」「ギャップと対応方針」「変更履歴と更新ルール」の章を残します。自動化しないケースの表の `case_id`・要求・優先度・結果の列は、サマリの件数、`relations.verifies`、トレースの表に数えます。生成した章を手で直すと、次の生成で消えます。
- frontmatter の `status` は前の版の値を残し、新しく作る文書は `draft` にします。出力は prettier で整形します。
- 設定の `output_locale` を `en` にすると、生成する章・表の列・結果の説明を英語で書きます。対象の表の列は `Requirement items to verify`・`Test code location`・`Supporting specs`・`Display name` の名前でも読みます。片方の言語で作った文書を、もう片方の設定で作り直せます。手で書いた章と表は訳さず、そのまま引き継ぎます。

検査の種別は次のとおりです。生成した文書のサマリにも、該当するテストと要求項目を示します。

| 種別                 | 検出するもの                                                                               | 既定で止める |
| -------------------- | ------------------------------------------------------------------------------------------ | ------------ |
| `unknown-id`         | 要求文書に存在しない ID を指す tag・自動化しないケース・対象の表の要求項目                 | ○            |
| `untested`           | 母集団の要求項目のうち、どの段にもテストも自動化しないケースもないもの（テストの無い要求） | ○            |
| `out-of-population`  | 存在するが母集団外の要求を指す tag                                                         | -            |
| `unassigned-in-term` | 対象の表でその term に割り当てていない要求を指す tag（`traceable` の段だけ）               | -            |
| `missing-in-term`    | その term に割り当てた要求項目で、有効なテストも自動化しないケースもないもの               | -            |
| `unmapped-test`      | どの対象の `テストコードの場所` にも入らないテスト                                         | -            |

## 8. 関連ガイド

| 詳細                | 参照先                                                                      |
| ------------------- | --------------------------------------------------------------------------- |
| CLI全体像と初期設定 | [[specdojo:waza-guide\|技の全体ガイド]]                                     |
| Schedule設計        | [Schedule設計ガイド](../guides/schedule-design-guide.md)                    |
| Schedule実行運用    | [Schedule実行運用ガイド](../guides/schedule-operation-guide.md)             |
| plan/result         | [plan/resultライフサイクルガイド](../guides/plan-result-lifecycle-guide.md) |
