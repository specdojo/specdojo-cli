// catalog の日本語の文の表。鍵と差し込む値の正本。
export const ja = {
  "document.title": "成果物カタログ: {domain}",
  "document.domain": "ドメイン: `{domain}`",

  "column.domain": "ドメイン",
  "column.name": "名称",
  "column.catalog": "成果物カタログ",
  "column.overview": "概要",

  "deliverable.unwritten": "本文を記述する",

  "read.noGroups": "groups の一覧がありません",

  "validate.reExportOnly":
    "evidence_refs path contains only re-exports (re-export だけ): {path}; reference the implementation body",

  "validate.deprecatedDocument":
    "廃止した文書を指しています ({path})。項目を外すか、後継の文書に直してください",

  "basedOn.missingCheckout":
    'リポジトリ "{repo}" が手元にありません（{root} に解決）。clone するか、SpecDojo の設定の repos の path を直してください',
  "basedOn.unresolvedRepository":
    "based_on を検証する文書のリポジトリを解決できません ({path}): {reason}",
  "basedOn.documentNotFound": "based_on を検証する文書が見つかりません ({path})",
  "basedOn.unreadable": "YAML を読めないため based_on を検証できません ({path}): {reason}",
  "basedOn.unresolved":
    "based_on '{ref}' を解決できません（プロジェクト内 deliverable にもグローバル ID にも一致しません）",
  "basedOn.self": "based_on が自分自身を参照しています",
  "basedOn.outsideClosure":
    "based_on '{ref}' ({id}) が depends_on の推移閉包に含まれていません。根拠にするなら、カタログのこの項目の depends_on に '{dependency}' を足してください。足すと依存が循環するときは、based_on から外して本文で参照してください",

  "plan.title": "成果物カタログ判定計画（{domain}）",
  "plan.question": "domain '{domain}' の成果物インスタンスを判定する",
  "plan.reason": "agent 判定が未実施のため、成果物インスタンスが未確定",
  "plan.nextAction": "{command} の指示で agent 判定を行う",
  "plan.existingCatalog": "既存カタログ。既存 local_id を落とす場合は exclusions に理由を残す",

  "scaffold.pendingHeading": "名前を決めると作れる文書（まだカタログに入っていません）:",
  "scaffold.nameValue": "名前",
  "scaffold.pendingName":
    "<名前> は対象を表す短い英小文字・数字・ハイフンの語に置き換えます（例: order）。",
  "scaffold.pendingForce":
    "--force の付いたコマンドは今のカタログのファイルを雛形から書き直します。手で直した内容があるときは、先に commit してください。",
  "scaffold.pendingMore":
    "同じ種類の 2 件目からは、dct-*.yaml の項目を写し、local_id・name・path を変えて足します。",
  "scaffold.undeclaredDomains":
    "カタログのファイルを作った領域は、dct-index.yaml の domains にも宣言してください（未宣言: {domains}）。",
  "scaffold.nothingInSize": "domain '{domain}' には、size '{size}' で作る文書がありません。",
  "scaffold.wouldDrop":
    "{path}: 次の文書がカタログから消えるため、書き直していません: {ids}。規模を上げる（全部入りは --size full）か、このファイルに手で足してください。",

  "generate.noDeliverables":
    "{plan}: deliverables が空のため生成できない（agent 判定を先に行う）。",
  "generate.blockingQuestion":
    "{plan}: 未確定の blocking な open_questions がある ({topic}): {question}",
  "generate.duplicateTemplateEntry":
    "template_local_id '{id}' が {first} と {second} の両方に定義されている。物理分割したテンプレート間で local_id を重複させない。",
  "generate.unknownTemplateEntry":
    "{localId}: template_local_id '{id}' が domain '{domain}' のテンプレートに存在しない。",
  "generate.kindMismatch":
    "{localId}: kind '{kind}' がテンプレート項目 '{id}' の kind '{templateKind}' と一致しない。",
  "generate.unknownExclusion":
    "exclusions: template_local_id '{id}' はテンプレートに存在しない（無視する）。",
  "generate.unresolvedPlaceholder": "{file}: {localId}: {field} '{value}' に未解決の placeholder",
  "generate.nothingToWrite": "{file}: 生成対象の成果物が 0 件のため出力しない。",
  "generate.instanceDropped":
    "{localId}: テンプレート項目 '{id}' が生成対象に含まれず、インスタンスを出力できなかった（kind を確認する）。",
  "generate.duplicateLocalId": "local_id '{id}' が {first} と {second} で重複している。",
  "generate.undecidedEntry":
    "{file}: template entry '{id}' が plan の deliverables / exclusions で明示的に判定されていない。採用する場合は deliverables、除外する場合は exclusions に記録する。",
  "generate.localIdInOtherDomain":
    "local_id '{id}' は別ドメインのカタログに既に存在する。プロジェクト内で一意にする。",
  "generate.notWritten": "Not written ({domain}): 検証エラーのため書き込みを中止した。",
  "generate.varWithPlan":
    "--var は --plan と併用できない。placeholder の値は dct-plan-<domain>.yaml の variables （根拠付き）を正本にする。",

  "prompt.input.data-flow": "データフロー（主要判定根拠）",
  "prompt.input.upstream-deliverable": "上流成果物",
  "prompt.input.existing-catalog": "既存カタログ（基準線）",
  "prompt.input.template": "テンプレート",
  "prompt.input.other": "その他",
  "prompt.title": "# DCT成果物インスタンス判定指示（{domain}）",
  "prompt.intro":
    "project {project} の domain `{domain}` について、下記の入力文書だけを読み、必要な成果物インスタンス・placeholder 値・採用しない候補・未確定事項を判定する。",
  "prompt.output.heading": "## 1. 出力",
  "prompt.output.path": "- 出力先: `{path}`",
  "prompt.output.schema": "- 準拠スキーマ: `{path}`（構造から外れた項目を追加しない）",
  "prompt.output.yamlOnly":
    "- 出力は YAML のみとする。判断の説明は `rationale` / `open_questions` に構造化して書く。",
  "prompt.output.notCatalog":
    "- 成果物カタログ（`dct-<domain>.yaml`）そのものを書かない。`groups` / `base_path` / `done_criteria` はテンプレートとジェネレーターの責務である。",
  "prompt.input.heading": "## 2. 入力",
  "prompt.input.templateLine": "- テンプレート: `{path}`（id: `{id}`）",
  "prompt.input.missing":
    "- 判定対象の入力文書が解決できていない。判定を行わず、入力不足として報告する。",
  "prompt.input.line": "- {label}: `{path}`",
  "prompt.input.only":
    "上記以外の文書を根拠にしない。追加の入力が必要な場合は `open_questions` に必要文書を書く。",
  "prompt.steps.heading": "## 3. 判定手順",
  "prompt.steps.read":
    "1. データフロー文書を読み、業務領域・処理単位・登場する情報の区分を洗い出す。",
  "prompt.steps.instances":
    "2. テンプレートの各項目について、この domain で必要なインスタンスを決める。",
  "prompt.steps.pattern":
    "3. `iteration_pattern` を決める。複数業務領域へ項目を複製する場合は `pattern-a`、単一業務領域を処理単位ごとの固定 `local_id` へ分割する場合は `pattern-b` とする。",
  "prompt.steps.patternA":
    "4. `pattern-a` では placeholder（`_TERM_` 等）ごとに `variables` へ値・根拠・理由を書き、`local_id` は展開後の値と一致させる。",
  "prompt.steps.patternB":
    "5. `pattern-b` では `variables` を使わず、処理単位ごとに固定 `local_id` を与え、由来するテンプレート項目を `template_local_id` に書く。",
  "prompt.steps.exclusions":
    "6. 採用しないテンプレート項目・業務領域は `exclusions` に候補と理由を書く。",
  "prompt.steps.open":
    "7. 入力から根拠を得られない placeholder・要否・名称・依存関係は確定させず、`open_questions` に理由と次のアクションを書く。",
  "prompt.rules.heading": "## 4. 判定の制約",
  "prompt.rules.evidence":
    "- すべての `deliverables[]` と `variables[]` に、入力文書の ID またはパスを `evidence` として1件以上書く。",
  "prompt.rules.noGuess":
    "- 根拠のない項目を推測で確定しない。確度が低い判断は `confidence: low` とし、`open_questions` を併記する。",
  "prompt.rules.localId":
    "- `local_id` は kebab-case とし、placeholder を残さない。プロジェクト内で一意にする。",
  "prompt.rules.dependsOn":
    "- `depends_on` には、この plan 内の `local_id` または既存カタログの `local_id` だけを書く。",
  "prompt.rules.existingCatalog":
    "- この domain には既存カタログがある（{paths}）。既存 `local_id` を落とす場合は `exclusions` に理由を書く。",
  "prompt.rules.existingPlan":
    "- 既存の判定結果 `{path}` がある。無条件に置き換えず、差分をレビューできる形で更新理由を `notes` に書く。",
  "prompt.finish.heading": "## 5. 完了確認",
  "prompt.finish.fix":
    "検証がエラーを返す場合は、推測で埋めずに指摘された項目を修正するか `open_questions` へ移す。",
} as const;
