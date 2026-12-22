// 個票の章を見出しで探すときの見出し名。日本語の個票と、英語の kata（docs/en の
// pjr-todo-template など）から作った個票の両方を受ける。章番号（`1.`）は任意とする。
// i18n-exempt: 個票の読み戻しに使う見出し。設定に関わらず両方の言語を受け、出力しない。
// `Completion criteria` は 0.20.0 より前の英語の見出し。その見出しで作られた個票のために残す。
export const TICKET_HEADING = {
  inputs: "(?:入力|Inputs?)",
  completion: "(?:完了条件|Done criteria|Completion criteria)",
  workItems: "(?:作業内容|Work items)",
} as const;

// `--section` で指す章の名前のうち、同じ章とみなす日本語と英語の組。設定の言語と個票の言語が違っても、
// どちらの名前でも章を見つける。
// i18n-exempt: 個票の読み戻しに使う見出し。出力しない。
const TICKET_SECTION_NAMES: readonly (readonly string[])[] = [
  ["概要", "Overview"],
  ["入力", "Inputs", "Input"],
  ["完了条件", "Done criteria", "Completion criteria"],
  ["作業内容", "Work items"],
  ["決定内容", "Decision"],
  ["対応結果", "Results"],
  ["進行中", "In progress"],
  ["判断待ち", "Awaiting decisions"],
  ["関連ドキュメント", "Related documents"],
];

/** `name` と同じ章を指す、ほかの言語の章の名前。組になっていない章は空を返す。 */
export function ticketSectionAliases(name: string): readonly string[] {
  const names = TICKET_SECTION_NAMES.find((entries) => entries.includes(name)) ?? [];
  return names.filter((entry) => entry !== name);
}

// 作業内容の表の列名。日本語は `状態`・`メモ`、英語は `State`・`Notes`。
// i18n-exempt: 個票の読み戻しに使う列名。両方の言語を受け、出力しない。
export const WORK_TABLE_STATE_HEADERS: readonly string[] = ["状態", "State"];
// i18n-exempt: 個票の読み戻しに使う列名。両方の言語を受け、出力しない。
export const WORK_TABLE_NOTE_HEADERS: readonly string[] = ["メモ", "Notes"];
export const WORK_TABLE_NO_HEADERS: readonly string[] = ["No"];
// i18n-exempt: 個票の読み戻しに使う列名。両方の言語を受け、出力しない。
export const WORK_TABLE_TITLE_HEADERS: readonly string[] = ["作業", "Work item", "Work", "Task"];
// i18n-exempt: 個票の読み戻しに使う列名。両方の言語を受け、出力しない。
export const WORK_TABLE_OWNER_HEADERS: readonly string[] = ["担当", "Owner"];

// exec plan に載せない個票の章（対応結果・関連ドキュメント）の見出し名。
// i18n-exempt: 個票の読み戻しに使う見出し。両方の言語を受け、出力しない。
export const TICKET_EXCLUDED_PLAN_TITLES =
  "(?:対応結果|関連ドキュメント|Results|Related documents)";

export function ticketHeadingRegex(title: string): RegExp {
  return new RegExp(`^##\\s+(?:\\d+\\.\\s*)?${title}\\s*$`, "i");
}
