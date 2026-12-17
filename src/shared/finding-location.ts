// 採点の指摘の位置を、文書の本文から探す（PJR-CP3B）。文書サイトは CLI のコードを import できないため、
// src/shared/finding-location.ts と packages/docs-site/.vitepress/finding-location.ts に同じ中身を置く。
// 片方を直したらもう片方へ写す（テストが一致を確かめる）。このファイルは何も import しない。

/** 記録した位置。line は Frontmatter を除く本文（YAML は全文）の 1 始まりの行番号。 */
export type RecordedLocation = { line?: number; anchor?: string; quote?: string };

/** 今の本文での位置。index は 0 始まりの行。 */
export type FindingPlace = {
  index: number;
  /** その行を含む章の見出し（`#` を除く）。見出しの行そのものも、その章とみなす。 */
  section?: string;
  /** 見出しの行を指す。 */
  isHeading: boolean;
};

const FENCE_RE = /^(`{3,}|~{3,})/;
const TABLE_RULE_RE = /^\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?$/;
const HEADING_RE = /^#{1,6}\s+(.*?)\s*#*$/;

// 引用（`>`）の中の表や囲みも、外にあるものと同じに扱う。
function unquoted(text: string): string {
  return text.trim().replace(/^(?:>\s*)+/, "");
}

/** 空行・表の罫線・コードの囲み。内容がなく、場所の手がかりにならない。 */
export function isContentlessLine(text: string): boolean {
  const line = unquoted(text);
  return line === "" || FENCE_RE.test(line) || TABLE_RULE_RE.test(line);
}

// 表の幅をそろえる空白と罫線の長さの違いを除き、同じ行かを比べられる形にする。
function comparable(text: string): string {
  const line = text
    .trim()
    .replace(/\s+/g, " ")
    .replace(/ ?\| ?/g, "|");
  return isContentlessLine(text) ? line.replace(/-+/g, "-") : line;
}

function headingsByLine(lines: readonly string[]): Map<number, string> {
  const headings = new Map<number, string>();
  let fence: string | undefined;
  for (const [index, line] of lines.entries()) {
    const marker = unquoted(line).match(FENCE_RE)?.[1];
    if (marker) {
      if (fence === undefined) fence = marker;
      else if (marker[0] === fence[0] && marker.length >= fence.length) fence = undefined;
      continue;
    }
    const heading = fence === undefined ? line.match(HEADING_RE)?.[1] : undefined;
    if (heading) headings.set(index, heading);
  }
  return headings;
}

function nearest(indexes: readonly number[], origin: number): number | undefined {
  // 以前の採点は対象の直前の行を申告したため、同じ近さなら後ろの行を採る。
  return indexes.reduce<number | undefined>(
    (best, index) =>
      best === undefined || Math.abs(index - origin) <= Math.abs(best - origin) ? index : best,
    undefined,
  );
}

/** 引用を含む行のうち、申告の行に最も近いもの（0 始まり）。 */
export function findQuoteLine(
  lines: readonly string[],
  quote: string,
  line = 1,
): number | undefined {
  if (isContentlessLine(quote)) return undefined;
  const wanted = comparable(quote);
  return nearest(
    lines.flatMap((text, index) =>
      !isContentlessLine(text) && comparable(text).includes(wanted) ? [index] : [],
    ),
    line - 1,
  );
}

/**
 * 内容のある行（0 始まり）。指す行が空行・罫線・囲みなら、同じ章の後ろの内容のある行、
 * なければ手前の内容のある行（章の見出しを含む）へ移す。
 */
export function nearestContentLine(lines: readonly string[], index: number): number | undefined {
  const start = Math.min(Math.max(index, 0), lines.length - 1);
  const headings = headingsByLine(lines);
  for (let next = start; next < lines.length; next += 1) {
    if (next > start && headings.has(next)) break;
    if (!isContentlessLine(lines[next])) return next;
  }
  for (let previous = start - 1; previous >= 0; previous -= 1) {
    if (!isContentlessLine(lines[previous])) return previous;
  }
  const first = lines.findIndex((text) => !isContentlessLine(text));
  return first === -1 ? undefined : first;
}

/**
 * 記録した位置を今の本文から探し直す。見つからなければ undefined を返し、呼び出し側は
 * 採点の後に変わった箇所として扱う。unchanged は、本文が採点の時点と同じことを表す。
 */
export function locateFinding(
  lines: readonly string[],
  recorded: RecordedLocation,
  options: { unchanged?: boolean; hasHeadings?: boolean } = {},
): FindingPlace | undefined {
  const headings =
    options.hasHeadings === false ? new Map<number, string>() : headingsByLine(lines);
  const anchor = recorded.anchor ?? "";
  const origin = Math.min(recorded.line ?? 1, lines.length) - 1;
  const place = (index: number): FindingPlace => {
    const heading = [...headings.keys()].filter((key) => key <= index).at(-1);
    return {
      index,
      ...(heading !== undefined ? { section: headings.get(heading) } : {}),
      isHeading: heading === index,
    };
  };

  if (!isContentlessLine(anchor)) {
    const wanted = comparable(anchor);
    const same = lines.flatMap((text, index) => (comparable(text) === wanted ? [index] : []));
    const index = nearest(same, origin);
    if (index !== undefined) return place(index);
  }
  if (recorded.quote) {
    const index = findQuoteLine(lines, recorded.quote, recorded.line);
    if (index !== undefined) return place(index);
  }
  if (!isContentlessLine(anchor) || lines[origin] === undefined) return undefined;

  // 罫線などは手がかりにならないため、同じ位置に残っているときだけ、その章を指す。
  // 空行はどこにでもあるため、本文が採点の時点と同じときだけ信じる。
  const remains = anchor.trim() !== "" && comparable(lines[origin]) === comparable(anchor);
  if (!options.unchanged && !remains) return undefined;
  const heading = [...headings.keys()].filter((key) => key <= origin).at(-1);
  const index = heading ?? nearestContentLine(lines, origin);
  return index === undefined ? undefined : place(index);
}
