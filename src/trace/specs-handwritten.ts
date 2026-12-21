import { readSpecdojoNamespace } from "../shared/frontmatter-namespace.js";
import { OUTPUT_LOCALES } from "../shared/output-locale.js";
import { extractSection, splitTableRow } from "../test-docs/markdown.js";
import { traceTranslator, type TraceTranslator } from "./messages/index.js";
import { specTraceNotice } from "./specs-render.js";
import type { SpecTraceConfig } from "./specs-types.js";

// 出力先に、生成では作れない手書きの章が残っている。書き込まずに止める。
export class HandwrittenSectionsError extends Error {}

// 前の版は設定の言語と違う言語で書かれていることがあるため、すべての言語の文を候補にする。
const TRANSLATORS = OUTPUT_LOCALES.map((locale) => traceTranslator(locale));
const NOTICES = TRANSLATORS.map((t) => withoutSpace(specTraceNotice(t)));
const NONE_LINES = TRANSLATORS.map((t) => t("common.none"));

interface LegacySection {
  titles: readonly string[];
  destination:
    | "handwritten.purposeDestination"
    | "handwritten.gapsDestination"
    | "handwritten.historyDestination";
}

// 以前の版で作成者が書いていた章と、その内容を移す先。
// i18n-exempt: 以前の版は日本語の見出しだけを書いた。読み戻しに使い、訳さない。
const LEGACY_SECTIONS: readonly LegacySection[] = [
  {
    titles: TRANSLATORS.map((t) => t("purpose.heading")),
    destination: "handwritten.purposeDestination",
  },
  { titles: ["ギャップと対応方針"], destination: "handwritten.gapsDestination" },
  { titles: ["変更履歴と更新ルール"], destination: "handwritten.historyDestination" },
];

// 以前の版が「ギャップと対応方針」に仮置きした表の見出し。
// i18n-exempt: 以前の版は日本語だけで書いた。読み戻しに使い、訳さない。
const LEGACY_GAP_HEADER = ["対象", "ギャップ", "直す生成元の成果物と直し方", "解消の判定条件"];
// その表の未記入の列。
// i18n-exempt: 以前の版は日本語だけで書いた。読み戻しに使い、訳さない。
const LEGACY_GAP_PLACEHOLDERS = [
  "_TODO_: 直す仕様または要求の文書と直し方を書く",
  "_TODO_: 再生成で解消と判定できる条件を書く",
];

function withoutSpace(text: string): string {
  return text.replace(/\s+/g, "");
}

// 以前の版の生成が書いた仮置き（`_TODO_` の行、未記入のギャップの表、`なし`）の行か。
function isPlaceholderLine(line: string): boolean {
  const text = line.trim();
  if (text.length === 0 || NONE_LINES.includes(text)) return true;
  if (!text.startsWith("|")) return /^(?:[-*]\s+)?_TODO_/.test(text);
  const cells = splitTableRow(text);
  return (
    cells.every((entry) => /^:?-+:?$/.test(entry)) ||
    cells.join("|") === LEGACY_GAP_HEADER.join("|") ||
    (cells.length === LEGACY_GAP_HEADER.length &&
      cells.slice(2).join("|") === LEGACY_GAP_PLACEHOLDERS.join("|"))
  );
}

function isHandwritten(section: string | null): boolean {
  if (section === null) return false;
  // 今の形で生成した章は、冒頭の定型の文で見分ける。整形による改行の違いは無視する。
  const content = withoutSpace(section);
  if (NOTICES.some((notice) => content.startsWith(notice))) return false;
  return !section.split(/\r?\n/).every(isPlaceholderLine);
}

// 前の版に手書きの章が残っていれば、移す先の案内を付けて止める。
export function assertNoHandwrittenSections(
  existing: string | undefined,
  config: SpecTraceConfig,
  t: TraceTranslator,
): void {
  if (existing === undefined) return;
  const remaining = LEGACY_SECTIONS.flatMap(({ titles, destination }) =>
    titles
      .filter((title) => isHandwritten(extractSection(existing, title)))
      .map((title) => ({ title, destination })),
  );
  if (remaining.length === 0) return;
  const status = readSpecdojoNamespace(existing).status;
  const lines = [
    t("handwritten.stopped", { path: config.out }),
    // 章の名前は、利用者が前の文書で探せるよう、書かれているとおりに示す。
    ...remaining.map(
      ({ title, destination }) =>
        `- ${t("handwritten.section", { title, destination: t(destination) })}`,
    ),
  ];
  if (typeof status === "string" && status !== config.status) {
    lines.push(`- ${t("handwritten.status", { previous: status, current: config.status })}`);
  }
  lines.push(t("handwritten.nextStep"));
  throw new HandwrittenSectionsError(lines.join("\n"));
}
