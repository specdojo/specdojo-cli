// grade の日本語の文の表。鍵と差し込む値の正本。
// 採点者・翻訳者への plan の文は agent への指示のため、ここへ移さない（PJR-BRCG）。
export const ja = {
  "structure.yamlMetadataMissing": "YAML のメタ情報 {key} が未設定です。",
  "structure.frontmatterMissing": "Frontmatter の specdojo.{key} が未設定です。",
  "structure.headingMissing": "本文に H1 見出しがありません。",
  "placeholder.unresolved": "未解決の {markers} が残っています。",

  "size.messagePrefix": "大きさの指標:",
  "size.sampleRatio":
    "本文が宣言された sample（{sample}）の {ratio} 倍（{characters} 字、sample は {sampleCharacters} 字）で、上限（minor {minor} 倍・major {major} 倍）を超えています。正本の再掲や同じ判断の言い直しを削る・まとめる・参照に置き換えてください。",
  "size.growthRatio":
    "本文が前回の grade の時点（{previousCharacters} 字）から {ratio} 倍（{characters} 字）に増え、上限（minor {minor} 倍・major {major} 倍）を超えています。手直しで足した記述が既存の判断の言い直しや正本の再掲になっていないか確かめ、削る・まとめる・参照に置き換えてください。",
  "size.operationsRatio":
    "文書の運用・検証の章が本文の {ratio}（{characters} 字）を占め、上限（minor {minor}・major {major}）を超えています。共通の正本（ドキュメントメタ情報標準など）にある運用の記述の再掲と、文書の品質の検査を業務の検証に入れた記述を、正本への参照に置き換えてください。",

  "discovery.unreadableCatalogs":
    "読めないカタログが {count} 件あるため、対象を決められません。直してから流し直してください: {files}",
  "discovery.unreadableResult": "grade: skipped {path}: 採点結果を読めません（{reason}）",
  "discovery.unreadableRulebookResult":
    "grade: {path}: rulebook の採点結果を読めないため、評価の日時を比べられません（{reason}）",
  "discovery.unreadableSchedule":
    "schedule を読めないため、割り当てのない文書を決められません。直してから流し直してください: {path}（{reason}）",
  "discovery.skippedCount": "grade: 読めないため対象から飛ばした文書: {count} 件",
  "recheck.unreadableResult": "recheck: {path}: 採点結果を読めません（{reason}）",

  "run.kataComplete": "完了 (complete)",
  "run.kataPending": "未実行 (pending)",
  "run.kataFailed": "失敗 (failed)",
} as const;
