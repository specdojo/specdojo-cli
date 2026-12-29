import { replaceTicketSection } from "./section.js";
import { TICKET_RESPONSE_TITLE, ticketSectionAliases } from "./ticket-headings.js";

// 雛形のまま（`_TODO_` の行）か、`-` だけの行。小節の見出しだけでは書いたことにしない。
const UNWRITTEN_LINE = /^(?:#.*|(?:[-*]\s+)?(?:-|_TODO_.*)?)$/u;

function isUnwritten(body: string): boolean {
  return body
    .split(/<!--[\s\S]*?-->/u)
    .join("")
    .split(/\r?\n/)
    .every((line) => UNWRITTEN_LINE.test(line.trim()));
}

/** 章ではなく表の行に対応結果を持つ個票（change-request）の、その行の内容。 */
function responseRow(content: string): string | undefined {
  const titles = [TICKET_RESPONSE_TITLE, ...ticketSectionAliases(TICKET_RESPONSE_TITLE)];
  for (const line of content.split(/\r?\n/)) {
    const cells = line.split(/(?<!\\)\|/u).map((cell) => cell.trim());
    if (cells.length >= 4 && titles.includes(cells[1]!)) return cells[2];
  }
  return undefined;
}

/**
 * 個票の対応結果がまだ書かれていないか。空・`-`・雛形の `_TODO_` だけのときに true を返す。
 * 対応結果を書く場所の無い個票は判定できないため false とする。
 */
export function ticketResponseMissing(content: string): boolean {
  let body: string | undefined;
  try {
    body = replaceTicketSection(content, TICKET_RESPONSE_TITLE, "").beforeBody;
  } catch {
    body = responseRow(content);
  }
  return body !== undefined && isUnwritten(body);
}
