// 個票の章を見出しで探すときの見出し名。日本語の個票と、英語の kata（docs/en の
// pjr-todo-template など）から作った個票の両方を受ける。章番号（`1.`）は任意とする。
export const TICKET_HEADING = {
  inputs: "(?:入力|Inputs?)",
  completion: "(?:完了条件|Completion criteria)",
  workItems: "(?:作業内容|Work items)",
} as const;

// 作業内容の表の列名。日本語は `状態`・`メモ`、英語は `State`・`Notes`。
export const WORK_TABLE_STATE_HEADERS: readonly string[] = ["状態", "State"];
export const WORK_TABLE_NOTE_HEADERS: readonly string[] = ["メモ", "Notes"];
export const WORK_TABLE_NO_HEADERS: readonly string[] = ["No"];
export const WORK_TABLE_TITLE_HEADERS: readonly string[] = ["作業", "Work item", "Work", "Task"];
export const WORK_TABLE_OWNER_HEADERS: readonly string[] = ["担当", "Owner"];

// exec plan に載せない個票の章（対応結果・関連ドキュメント）の見出し名。
export const TICKET_EXCLUDED_PLAN_TITLES =
  "(?:対応結果|関連ドキュメント|Results|Related documents)";

export function ticketHeadingRegex(title: string): RegExp {
  return new RegExp(`^##\\s+(?:\\d+\\.\\s*)?${title}\\s*$`, "i");
}
