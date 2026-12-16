import { readSpecdojoNamespace } from "../shared/frontmatter-namespace.js";
import { extractSection, splitTableRow } from "../test-docs/markdown.js";
import { SPEC_TRACE_NOTICE } from "./specs-render.js";
import type { SpecTraceConfig } from "./specs-types.js";

// 出力先に、生成では作れない手書きの章が残っている。書き込まずに止める。
export class HandwrittenSectionsError extends Error {}

// 以前の版で作成者が書いていた章と、その内容を移す先。
const LEGACY_SECTIONS: ReadonlyArray<{ title: string; destination: string }> = [
  {
    title: "目的と適用範囲",
    destination: "目的は設定の `purpose`、対象外とその理由は設定の `out_of_scope` に書く",
  },
  {
    title: "ギャップと対応方針",
    destination: "直し方・担当・期限は登録簿の項目（`specdojo register add`）に書く",
  },
  {
    title: "変更履歴と更新ルール",
    destination: "履歴は Git、更新の決まりは rulebook が正本のため、移さなくてよい",
  },
];

// 以前の版が「ギャップと対応方針」に仮置きした表の見出しと、未記入の列。
const LEGACY_GAP_HEADER = ["対象", "ギャップ", "直す生成元の成果物と直し方", "解消の判定条件"];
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
  if (text.length === 0 || text === "なし") return true;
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
  if (withoutSpace(section).startsWith(withoutSpace(SPEC_TRACE_NOTICE))) return false;
  return !section.split(/\r?\n/).every(isPlaceholderLine);
}

// 前の版に手書きの章が残っていれば、移す先の案内を付けて止める。
export function assertNoHandwrittenSections(
  existing: string | undefined,
  config: SpecTraceConfig,
): void {
  if (existing === undefined) return;
  const remaining = LEGACY_SECTIONS.filter((entry) =>
    isHandwritten(extractSection(existing, entry.title)),
  );
  if (remaining.length === 0) return;
  const status = readSpecdojoNamespace(existing).status;
  const lines = [
    `${config.out}: 手で書いた章が残っているため、書き込まずに止めた。全体を生成する形に変わり、次の章の内容は引き継がない。`,
    ...remaining.map((entry) => `- 「${entry.title}」: ${entry.destination}`),
  ];
  if (typeof status === "string" && status !== config.status) {
    lines.push(
      `- frontmatter の \`status\`（\`${status}\`）: 残すなら設定の \`status\` に書く。今の設定では \`${config.status}\` になる`,
    );
  }
  lines.push("移した後に、前の文書から上に挙げた章を消して流し直す。");
  throw new HandwrittenSectionsError(lines.join("\n"));
}
