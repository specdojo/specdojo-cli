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

  "basedOn.missingCheckout":
    'リポジトリ "{repo}" が手元にありません（{root} に解決）。clone するか、SpecDojo の設定の repos の path を直してください',
  "basedOn.unresolvedRepository":
    "based_on を検証する文書のリポジトリを解決できません ({path}): {reason}",
  "basedOn.documentNotFound": "based_on を検証する文書が見つかりません ({path})",
  "basedOn.unresolved":
    "based_on '{ref}' を解決できません（プロジェクト内 deliverable にもグローバル ID にも一致しません）",
  "basedOn.self": "based_on が自分自身を参照しています",
  "basedOn.outsideClosure":
    "based_on '{ref}' ({id}) が depends_on の推移閉包に含まれていません（根拠ドキュメントは先行成果物である必要があります）",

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
} as const;
