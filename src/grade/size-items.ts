// 大きさの指標を補正するための、項目の数え方（PJR-TTX6）。
// 型ごとの設定を持たず、文書の形だけで数える。同じ本文からは必ず同じ値になる。

export const TABLE_SEPARATOR_RE = /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)*\|?\s*$/;
export const HEADING_RE = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
export const FENCE_RE = /^\s*(`{3,}|~{3,})/;

/** rows: 表のデータ行、blocks: 見出しが ID で始まる節、edges: 図の関係線。 */
export const SIZE_ITEM_KINDS = ["rows", "blocks", "edges"] as const;
export type SizeItemKind = (typeof SIZE_ITEM_KINDS)[number];
export type SizeItemTotals = Record<SizeItemKind, { count: number; characters: number }>;

// 比べる基準を sample の文字数の何倍まで上げるか。項目がどれだけ多くても、これより先は上限を
// 上げない。実在の文書で最も項目の多い生成の対応表（sample の 7 倍ほど）が収まる位置に置いた。
export const MAX_SIZE_ALLOWANCE_FACTOR = 8;

// 章番号の後が `BAC-01`・`SAC-SEC-01`・`scf-001` のような ID で始まるか、末尾の括弧に ID を持つ見出し。
// i18n-exempt: 文書の見出しを読み取る形で、画面にも文書にも出さない。
const ITEM_HEADING_RE =
  /^(?:\d+(?:\.\d+)*[.．]?\s+)?`?[A-Za-z][A-Za-z0-9]*(?:-[A-Za-z0-9]+)*-\d+\b|[（(]`?[A-Za-z][A-Za-z0-9]*(?:-[A-Za-z0-9]+)*-\d+`?[）)]$/;
const EDGE_RES: Record<string, RegExp | undefined> = {
  mermaid: /\S\s*(?:--|==|\.\.|->)/,
  d2: /\S\s*(?:->|<-|--)/,
};
const EMPTY_CELL_RE = /^[-–—―]*$/u;

const length = (text: string): number => [...text.replace(/\s+/gu, "")].length;

export function isItemHeading(heading: string): boolean {
  return ITEM_HEADING_RE.test(heading);
}

// 1 行は 1 つの項目にだけ数える。節の中の表の行と図の線は、節ではなく行・線の側に数える。
// 中身が 2 欄に満たない行、本文のない節、同じ文の繰り返しは項目にしない。
export function measureSizeItems(body: string): SizeItemTotals {
  const totals: SizeItemTotals = {
    rows: { count: 0, characters: 0 },
    blocks: { count: 0, characters: 0 },
    edges: { count: 0, characters: 0 },
  };
  const seen = new Set<string>();
  const add = (kind: SizeItemKind, text: string, characters = length(text)): void => {
    const key = `${kind}:${text.replace(/\s+/gu, "")}`;
    if (seen.has(key)) return;
    seen.add(key);
    totals[kind].count += 1;
    totals[kind].characters += characters;
  };

  let fence: { marker: string; language: string } | undefined;
  let block: { level: number; heading: string; lines: string[] } | undefined;
  let isInTable = false;
  let previous = "";
  const closeBlock = (): void => {
    const text = block?.lines.join("\n") ?? "";
    if (block && length(text) > 0) add("blocks", text, length(block.heading) + length(text));
    block = undefined;
  };

  for (const line of body.split(/\r?\n/)) {
    const marker = line.match(FENCE_RE)?.[1][0];
    if (marker && (!fence || fence.marker === marker)) {
      fence = fence
        ? undefined
        : { marker, language: line.replace(/^\s*[`~]+\s*/, "").split(/[\s{]/)[0] };
      isInTable = false;
      block?.lines.push(line);
      continue;
    }
    if (fence) {
      if (EDGE_RES[fence.language]?.test(line) && !/^\s*(?:%%|#|-{3,}\s*$)/.test(line))
        add("edges", line);
      else block?.lines.push(line);
      continue;
    }
    const heading = line.match(HEADING_RE);
    if (heading) {
      const level = heading[1].length;
      if (block && level <= block.level) closeBlock();
      if (!block && level >= 2 && isItemHeading(heading[2])) {
        block = { level, heading: line, lines: [] };
        previous = line;
        continue;
      }
    }
    const isPipe = line.trim().startsWith("|");
    if (isPipe && TABLE_SEPARATOR_RE.test(line) && previous.trim().startsWith("|")) {
      isInTable = true;
    } else if (isInTable && isPipe) {
      const cells = line
        .trim()
        .split(/(?<!\\)\|/)
        .slice(1, -1);
      if (cells.filter((cell) => !EMPTY_CELL_RE.test(cell.trim())).length >= 2) add("rows", line);
    } else {
      isInTable = false;
      block?.lines.push(line);
    }
    previous = line;
  }
  closeBlock();
  return totals;
}

// 増えた項目に認める文字数。項目 1 件には sample の 1 件の平均までしか認めず、実際に増えた文字数も
// 超えない。短い行を足して本文の言い直しの分まで上限を上げたり、1 件を長く書いて上限を上げたりは
// できない。sample にない種類の項目は、比べる基準がないため補正しない。項目の合計が sample 以下なら
// 0 を返し、上限を変えない。
export function sizeItemAllowance(
  document: SizeItemTotals,
  sample: SizeItemTotals,
  sampleCharacters: number,
): number {
  const count = (totals: SizeItemTotals): number =>
    SIZE_ITEM_KINDS.reduce((sum, kind) => sum + totals[kind].count, 0);
  if (count(document) <= count(sample)) return 0;
  const total = SIZE_ITEM_KINDS.reduce((sum, kind) => {
    const base = sample[kind];
    const extra = document[kind].count - base.count;
    if (extra <= 0 || base.count === 0) return sum;
    const added = Math.max(0, document[kind].characters - base.characters);
    return sum + Math.min(added, (extra * base.characters) / base.count);
  }, 0);
  return Math.round(Math.min(total, sampleCharacters * (MAX_SIZE_ALLOWANCE_FACTOR - 1)));
}
