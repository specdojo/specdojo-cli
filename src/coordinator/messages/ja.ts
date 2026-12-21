export const ja = {
  "common.none": "なし",

  "dashboard.heading": "統括 {coordinator}（{collectedAt}、期限の基準日 {today}）",
  "dashboard.refs": "{count}（{refs}）",
  "dashboard.column.overdue": "期限超過",
  "dashboard.column.blocked": "依存で停止",
  "dashboard.column.inbox": "受信箱",

  "plan.title": "{date} の実行計画",
  "plan.description": "{date} に autopilot を付ける項目の計画（{count} 件）",
  "plan.section": "決定内容",
  "plan.column.order": "順",
  "plan.column.reason": "理由",
  "plan.column.difficulty": "難しさ",
  "plan.collectedAt": "`coordinator collect` の実行時刻: {time}",
  "plan.readCommits": "{project}（{repository}）の読んだ commit: {commits}",
  "plan.unreadable": "{project}（{repository}）は読めなかった: {reason}",
} as const;
