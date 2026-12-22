// exec の日本語の文の表。鍵と差し込む値の正本で、en.ts は同じ鍵を持つ。
import type { SourceMessages } from "../../shared/messages.js";

export const ja = {
  "gantt.projectTitle": "プロジェクトガントチャート",
  "gantt.milestonesTitle": "マイルストーン概要",
  "gantt.trackTitle": "トラックガントチャート（{track}）",
  "gantt.defaultHeading": "ガントチャート",
  "gantt.caption":
    "1 タスク 1 行で表示します。1 日の長さは {count} 時間で、休日と週末は空白のままとし、次の稼働日に作業を再開します。タスクが無い期間は ⋯ で圧縮表示します。",
  "gantt.milestones": "マイルストーン",
  "gantt.gapDays": "⋯{days}日",
  "gantt.column.code": "コード",
  "gantt.column.deliverable": "成果物名",
  "gantt.column.phaseSet": "フェーズセット",
  "gantt.column.phase": "フェーズ",

  "progress.heading": "進捗サマリー",
  "progress.judgement": "判定: {judgement}",
  "progress.overview": "概況: {overview}",
  "progress.cause": "主な要因: {cause}",
  "progress.actionsHeading": "今後のアクション案",

  "progress.unknown": "要確認",
  "progress.unknown.overview": "開始日または進捗比較に必要な情報が不足しています。",
  "progress.unknown.cause": "開始日未設定のため、計画との差分を自動判定できません。",
  "progress.unknown.action": "プロジェクト開始日を設定し、進捗判定条件を確定してください。",

  "progress.overdue": "遅延",
  "progress.overdue.overview":
    "{today} 時点では予定完了日 {plannedEnd} を超過しており、実績進捗は {actual}% です。",
  "progress.overdue.cause":
    "予定完了日を過ぎた時点で未完了タスクが残っており、残作業 {count} 件が残っています。",
  "progress.overdue.action": "未完了タスクを完了優先で処理し、残作業を即時に見える化してください。",
  "progress.overdue.next": "次の着手候補 {taskId} を最優先で処理できるか確認してください。",
  "progress.overdue.noNext": "依存完了と完了登録を直ちに確認し、残タスクを順次消化してください。",

  "progress.early": "前倒しで進行中",
  "progress.early.overview":
    "{today} 時点では計画開始日 {plannedStart} 前ですが、先行着手が進んでいます。",
  "progress.early.cause":
    "開始日前のため本来の進捗遅れはなく、doing {count} 件で先行準備が進んでいます。",
  "progress.early.action":
    "進行中タスクを完了させ、開始日までにクリティカルパスの先頭を空けてください。",
  "progress.early.next": "次の着手候補 {taskId} の前提条件を開始日までに確認してください。",
  "progress.early.noNext": "開始日までに次の着手候補と担当を確定してください。",

  "progress.notStarted": "開始前",
  "progress.notStarted.overview": "{today} 時点では計画開始日 {plannedStart} 前です。",
  "progress.notStarted.cause":
    "未着手でも計画上の遅れではなく、まだ実行開始タイミングに入っていません。",
  "progress.notStarted.action": "開始日に着手できるように担当者と実行順序を最終確認してください。",
  "progress.notStarted.next":
    "最初の着手候補 {taskId} に必要な入力・レビュー観点を事前に揃えてください。",
  "progress.notStarted.noNext": "開始時点の最初の着手候補を確定してください。",

  "progress.behind": "遅れ気味",
  "progress.behind.overview":
    "{today} 時点の実績進捗は {actual}% 相当で、計画進捗 {expected}% を下回っています。",
  "progress.behind.blockedCause": "blocked が {count} 件あり、滞留が進捗を押し下げています。",
  "progress.behind.paceCause": "完了・進行中件数が計画消化ペースに対して不足しています。",
  "progress.behind.blockedAction": "blocked タスクの解消担当と期限を直ちに決めてください。",
  "progress.behind.paceAction": "クリティカルパス上の進行中タスクを優先完了させてください。",
  "progress.behind.next": "次の着手候補 {taskId} を前倒しで着手できるか確認してください。",
  "progress.behind.noNext": "Ready タスクが不足していないか依存関係と完了登録を確認してください。",

  "progress.onTrack": "順調",
  "progress.onTrack.overview":
    "{today} 時点の実績進捗は {actual}% 相当で、計画進捗 {expected}% に対して大きな遅れはありません。",
  "progress.onTrack.criticalCause":
    "クリティカルパス上のタスクが {count} 件進行中で、主要経路の作業が継続しています。",
  "progress.onTrack.readyCause": "blocked がなく、Ready タスク {count} 件を維持できています。",
  "progress.onTrack.action": "進行中タスクの完了登録を遅らせず、実績状態を最新化してください。",
  "progress.onTrack.next":
    "次の着手候補 {taskId} を待たせないよう、依存完了の確認を継続してください。",
  "progress.onTrack.noNext":
    "Ready タスクを切らさないよう、後続依存の完了条件を継続確認してください。",
} as const satisfies SourceMessages;
