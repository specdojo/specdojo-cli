// trace の日本語の文の表。鍵と差し込む値の正本。
export const ja = {
  "common.none": "なし",
  "common.listSeparator": "、",

  "column.item": "項目",
  "column.content": "内容",
  "column.outOfScope": "対象外",
  "column.reason": "理由",
  "column.requirementId": "要求ID",
  "column.requirementSummary": "要求要約",
  "column.satisfyingSpecIds": "対応仕様ID",
  "column.status": "充足状況",
  "column.gap": "ギャップ",
  "column.notes": "備考",
  "column.specId": "仕様ID",
  "column.declaration": "`relations.satisfies` の宣言",
  "column.count": "件数",

  "status.not-started": "未着手",
  "status.partial": "一部充足",
  "status.satisfied": "充足",

  "finding.unknownDeclaration":
    "{spec} の `relations.satisfies` が存在しない要求 {requirement} を指す",
  "finding.unknownItem": "{spec} の本文の {tag} が存在しない要求を指す",
  "finding.undeclaredRelation":
    "{spec} の本文の {tag} の要求文書 {document} が `relations.satisfies` にない（対応に数えない）",
  "finding.documentOnly":
    "{spec} は要求文書 {document} を宣言したが、本文に項目 ID（`@req:{documentId}:<項目ID>`）を書いていない",
  "finding.outOfPopulation": "{spec} が母集団外の要求 {requirement} を指す",
  "finding.unmappedSpec": "{spec} がどの母集団の要求項目にも対応しない",
  "finding.unsatisfied": "要求 {requirement} に対応する仕様がない",

  "gap.emptyDeclaration": "`relations.satisfies` が空で、どの要求を充足するか不明",
  "gap.noItemIds": "本文に充足する要求の項目 ID を書いていない（{documents}）",
  "gap.notInPopulation": "宣言した要求が母集団の要求項目に対応しない",
  "gap.noSpec": "対応する仕様がない",
  "gap.unresolved": "{spec} に未決事項が {count} 件残る",
  "gap.notReady": "{spec} が `ready` でない（{status}）",

  "specs.title": "トレーサビリティ（要求→仕様）",

  "purpose.heading": "目的と適用範囲",
  "purpose.notice":
    "本書は `{command}` が要求文書・仕様の文書・生成の設定から作る。手で直さず、生成元を直して生成し直す。",
  "purpose.default":
    "要求文書（{requirements}）の要求と、仕様の抽出範囲（{range}）にある仕様の対応を示す。仕様のない要求と、どの要求にも対応しない仕様を見つけるために使う。",
  "purpose.outOfScope": "対象外は次のとおり。",
  "purpose.noOutOfScope": "対象外の指定はない。",
  "purpose.noOutOfScopeButOutside":
    "対象外の指定はない。母集団に入れていない要求項目は「トレース対象の前提」に示す。",

  "premises.heading": "トレース対象の前提",
  "premises.population": "要求の母集団",
  "premises.populationDocument": "{document}（{count} 件）",
  "premises.populationTotal": "{documents}。計 {count} 件",
  "premises.outside": "母集団外の要求項目",
  "premises.range": "仕様の抽出範囲",
  "premises.rangeWithPattern": "{path}（id が {pattern} に合うもの）",
  "premises.rangeTotal": "{range}。{count} 件",
  "premises.unit": "トレース単位",
  "premises.unitValue":
    "1 要求項目に 0 件以上の仕様（1:N）。1 つの仕様は複数の要求項目を充足できる",
  "premises.notation": "対応の書き方",
  "premises.notationValue":
    "仕様の frontmatter の `relations.satisfies` に要求文書の ID、本文に `@req:<要求文書ID>:<項目ID>`",
  "premises.command": "生成の手段",

  "matrix.heading": "トレースマトリクス",
  "matrix.emptyDeclaration": "空",
  "matrix.noUnmapped": "どの要求項目にも対応しない仕様: なし",

  "summary.heading": "充足状況サマリ",
  "summary.total": "合計",
  "summary.unmapped":
    "どの要求項目にも対応しない仕様は {count} 件であり、充足状況ごとの件数に含めない。",

  "gaps.heading": "ギャップ",
  "gaps.none": "充足していない要求: なし",
  "gaps.howToManage": "直し方・担当・期限は本書に書かず、プロジェクト登録簿の項目で管理する。",

  "handwritten.stopped":
    "{path}: 手で書いた章が残っているため、書き込まずに止めた。全体を生成する形に変わり、次の章の内容は引き継がない。",
  "handwritten.section": "「{title}」: {destination}",
  "handwritten.purposeDestination":
    "目的は設定の `purpose`、対象外とその理由は設定の `out_of_scope` に書く",
  "handwritten.gapsDestination":
    "直し方・担当・期限は登録簿の項目（`specdojo register add`）に書く",
  "handwritten.historyDestination":
    "履歴は Git、更新の決まりは rulebook が正本のため、移さなくてよい",
  "handwritten.status":
    "frontmatter の `status`（`{previous}`）: 残すなら設定の `status` に書く。今の設定では `{current}` になる",
  "handwritten.nextStep": "移した後に、前の文書から上に挙げた章を消して流し直す。",

  "staleReport.title": "根拠が変わった文書 朝報告 {date}",
  "staleReport.createdAt": "作成: `{time}`",
  "staleReport.command": "コマンド: `{command}`",
  "staleReport.counts":
    "件数: 照らした {checked}、根拠が変わった {stale}、記録なし {noBaseline}、未作成 {notCreated}、比べられない {unavailable}",
  "staleReport.staleHeading": "根拠が変わった文書",
  "staleReport.none": "ありません",
  "staleReport.document": "`{path}`（`{id}`）: 記録 `{recordedAt}`（`{method}`）",
  "staleReport.nextStep":
    "文書を直して grade するか、直さなくてよいときは `{command}` で記録を更新する。",
  "staleReport.unavailableHeading": "比べられない文書",
  "staleReport.skippedCatalogsHeading": "読めないカタログ（載っている文書を照らしていない）",

  "skipped.catalog": "読めないカタログ: {path}: {reason}",
  "skipped.document": "確かめられない文書: {path} [{id}]: {reason}",
  "skipped.invalidStatus": "メタ情報の status が文字列でない",
  "skipped.notFoundWithCatalogs": "読めないカタログがあり、そこに載っている可能性がある（{files}）",
  "skipped.annotation":
    "読めないため確かめていないものが {count} 件ある（内訳はジョブのログの「読めないカタログ」と「確かめられない文書」の行）",
} as const;
