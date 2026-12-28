import type { OutputLocale } from "../shared/output-locale.js";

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
// どちらの名前でも章を見つける。同梱の個票の雛形（pjr-*-template）にある章をすべて載せる。
// i18n-exempt: 個票の読み戻しに使う見出し。出力しない。
const TICKET_SECTION_NAMES: readonly { ja: string; en: readonly string[] }[] = [
  { ja: "概要", en: ["Overview"] },
  { ja: "入力", en: ["Inputs", "Input"] },
  { ja: "完了条件", en: ["Done criteria", "Completion criteria"] },
  { ja: "作業内容", en: ["Work items"] },
  { ja: "対応結果", en: ["Results"] },
  { ja: "関連ドキュメント", en: ["Related documents"] },
  // issue・risk
  { ja: "課題内容", en: ["Issue"] },
  { ja: "影響範囲", en: ["Impact"] },
  { ja: "対応方針", en: ["Response"] },
  { ja: "リスク内容", en: ["Risk"] },
  { ja: "影響評価", en: ["Impact assessment"] },
  { ja: "モニタリング", en: ["Monitoring"] },
  // decision・question
  { ja: "背景", en: ["Background"] },
  { ja: "検討した選択肢", en: ["Options considered"] },
  { ja: "決定内容", en: ["Decision"] },
  { ja: "採択理由", en: ["Rationale for adoption"] },
  { ja: "承認", en: ["Approval"] },
  { ja: "影響範囲とフォローアップ", en: ["Impact and follow-up"] },
  { ja: "確認事項", en: ["Matters to confirm"] },
  { ja: "回答候補", en: ["Candidate answers"] },
  { ja: "回答・結論", en: ["Answer and conclusion"] },
  // change-request
  { ja: "変更要求", en: ["Change request"] },
  { ja: "審査・決定", en: ["Review and decision"] },
  { ja: "実施追跡", en: ["Implementation tracking"] },
  // note
  { ja: "メモ", en: ["Notes"] },
  { ja: "背景・文脈", en: ["Background and context"] },
  { ja: "フォローアップ", en: ["Follow-up"] },
  // epic（完了の章の名前は、日本語だけ todo と違う）
  { ja: "範囲（track と domain）", en: ["Scope (track and domains)"] },
  { ja: "完了の判断の基準", en: ["Done criteria"] },
  { ja: "子項目", en: ["Child items"] },
  // handoff
  { ja: "引き継ぎ元と先", en: ["From and to"] },
  { ja: "有効な承認の範囲", en: ["Valid approval scope"] },
  { ja: "進行中", en: ["In progress"] },
  { ja: "判断待ち", en: ["Awaiting decisions"] },
  { ja: "注意点", en: ["Cautions"] },
];

/** `name` と同じ章を指す、ほかの章の名前。組になっていない章は空を返す。 */
export function ticketSectionAliases(name: string): readonly string[] {
  const names = TICKET_SECTION_NAMES.map(({ ja, en }) => [ja, ...en]).filter((entries) =>
    entries.includes(name),
  );
  return [...new Set(names.flat())].filter((entry) => entry !== name);
}

/**
 * 章の名前（番号なし）から個票の言語を読む。1 つの登録簿に両方の言語の個票が混ざるため、章を足すときは
 * 設定ではなく個票に合わせる。英語の章だけが見つかれば `en`、それ以外は `ja` とする。
 */
export function ticketLocaleFromSections(names: readonly string[]): OutputLocale {
  if (TICKET_SECTION_NAMES.some(({ ja }) => names.includes(ja))) return "ja";
  return TICKET_SECTION_NAMES.some(({ en }) => en.some((name) => names.includes(name)))
    ? "en"
    : "ja";
}

// 個票に「入力」の章が無いときに足す見出し。
// i18n-exempt: 個票の本文に合わせて選ぶ見出し。設定の言語では選ばない。
export const TICKET_INPUTS_TITLE: Readonly<Record<OutputLocale, string>> = {
  ja: "入力",
  en: "Inputs",
};

// 実施内容を書く章。英語の名前は ticketSectionAliases で引く。
// i18n-exempt: 個票の読み戻しに使う見出し。出力しない。
export const TICKET_RESPONSE_TITLE = "対応結果";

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
