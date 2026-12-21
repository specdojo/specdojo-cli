export const ja = {
  "common.listSeparator": "、",

  "phase.before": "入れる前・今の版",
  "phase.after": "入れた後・新しい版",

  "operation.copy": "`{from}` を `{to}` へ写す",
  "operation.delete": "`{key}` を消す",
  "operation.requireMissing": "`{key}` があれば止まる",

  // {description} は、空か、末尾に空白を付けたお知らせの説明。
  "step.run": "[{phase}] {description}`{command}` を流す。",
  "step.editConfig":
    "[設定の書き換え] {description}（`.specdojo/specdojo.config.json` の project の設定: {operations}）",
  "step.manualBefore": "[入れる前・人が行う] {action}",
  "step.manualAfter": "[入れた後・人が行う] {action}",

  "ticket.input":
    "specdojo {version} の移行のお知らせ `{marker}` から起票した（この印で同じお知らせを 2 回は起票しない）",
  "ticket.completion": "完了条件",
  "ticket.workItems": "作業内容",
  "ticket.workHeader": "| No  | 作業 | 担当 | 状態 | メモ |",
} as const;
