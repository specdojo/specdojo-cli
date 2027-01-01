// 利用者が直した YAML に、コメント・並び・書き方を残したまま項目を足す。
//
// js-yaml は読み込みでコメントを捨てるため、書き直すと利用者の手直しが消える。行を差し込んだ後に読み直し、
// 値として足した結果と一致するときだけ返す。扱えない書き方では投げ、呼び出し側はファイルを変えない。
import { isDeepStrictEqual } from "node:util";
import { dump, load } from "./yaml.js";

/** `path` の一覧に `items` を足すか、`path` の表に `entries` を足す。`path` が空なら文書の直下を指す。 */
export type YamlAddition =
  { path: string[]; items: unknown[] } | { path: string[]; entries: Record<string, unknown> };

type Block = {
  keyLine: number;
  /** キーの行の、値にあたる部分（コメントを除く）。 */
  inline: string;
  start: number;
  end: number;
  indent: number;
};

const isContent = (line: string): boolean => !/^\s*(?:#.*)?$/u.test(line);
const indentOf = (line: string): number => /^ */u.exec(line)![0].length;
const isItem = (line: string): boolean => /^\s*-(?:\s|$)/u.test(line);

function firstContent(lines: string[], start: number, end: number): number | undefined {
  for (let index = start; index < end; index += 1) if (isContent(lines[index]!)) return index;
  return undefined;
}

function findBlock(lines: string[], path: string[]): Block | undefined {
  let start = 0;
  let end = lines.length;
  let block: Block | undefined;
  for (const key of path) {
    const first = firstContent(lines, start, end);
    if (first === undefined) return undefined;
    const indent = block ? indentOf(lines[first]!) : 0;
    let keyLine = -1;
    let rest = "";
    for (let index = first; index < end; index += 1) {
      const line = lines[index]!;
      if (!isContent(line) || indentOf(line) !== indent) continue;
      const match = /^\s*(?:"([^"]+)"|'([^']+)'|([^\s"'#:]+))\s*:(?=\s|$)(.*)$/u.exec(line);
      if (match && (match[1] ?? match[2] ?? match[3]) === key) {
        keyLine = index;
        rest = match[4]!;
        break;
      }
    }
    if (keyLine < 0) return undefined;
    let next = keyLine + 1;
    while (next < end) {
      const line = lines[next]!;
      if (
        isContent(line) &&
        indentOf(line) <= indent &&
        !(indentOf(line) === indent && isItem(line))
      ) {
        break;
      }
      next += 1;
    }
    start = keyLine + 1;
    end = next;
    block = { keyLine, inline: rest.replace(/(?:^|\s)#.*$/u, "").trim(), start, end, indent };
  }
  return block;
}

/**
 * 差し込む行。最後の項目の後に続く、親より深く字下げしたコメントは最後の項目のものとみて、その後にする。
 * 親と同じ深さのコメントは、次のキーの説明とみて前に差し込む。
 */
function insertionLine(lines: string[], start: number, end: number, parentIndent: number): number {
  for (let index = end - 1; index >= start; index -= 1) {
    const line = lines[index]!;
    if (isContent(line) || (line.trim() !== "" && indentOf(line) > parentIndent)) return index + 1;
  }
  return start;
}

function indented(value: unknown, indent: number): string[] {
  return dump(value, { lineWidth: 120, noRefs: true })
    .trimEnd()
    .split("\n")
    .map((line) => (line === "" ? line : " ".repeat(indent) + line));
}

function insert(lines: string[], addition: YamlAddition): void {
  const value = "items" in addition ? addition.items : addition.entries;
  const block = addition.path.length > 0 ? findBlock(lines, addition.path) : undefined;
  if (addition.path.length > 0 && !block) {
    const parent = addition.path.slice(0, -1);
    insert(lines, { path: parent, entries: { [addition.path.at(-1)!]: value } });
    return;
  }
  if (block && block.inline !== "") {
    const flow = /^\[(.*)\]$/u.exec(block.inline);
    if (flow?.[1]?.trim() && "items" in addition) {
      // 1 行の一覧（`[a]`）は、その書き方のまま足す。
      const items = addition.items.map((item) => JSON.stringify(item));
      const next = `[${[flow[1].trim().replace(/,$/u, ""), ...items].join(", ")}]`;
      lines[block.keyLine] = lines[block.keyLine]!.replace(block.inline, () => next);
      return;
    }
    if (!/^(?:\[\s*\]|\{\s*\})$/u.test(block.inline)) {
      throw new Error(`unsupported style at ${addition.path.join(".")}`);
    }
    lines[block.keyLine] = lines[block.keyLine]!.replace(block.inline, "").trimEnd();
  }
  const start = block?.start ?? 0;
  const end = block?.end ?? lines.length;
  const first = firstContent(lines, start, end);
  const indent = !block ? 0 : first === undefined ? block.indent + 2 : indentOf(lines[first]!);
  const at = insertionLine(lines, start, end, block?.indent ?? -1);
  lines.splice(at, 0, ...indented(value, indent));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** 読み込んだ値に足した結果。元の値は変えない。 */
export function applyYamlAdditions(value: unknown, additions: readonly YamlAddition[]): unknown {
  const root: unknown = structuredClone(value) ?? {};
  for (const addition of additions) {
    let current = root;
    for (const [index, key] of addition.path.entries()) {
      if (!isRecord(current)) throw new Error(`${addition.path.join(".")} is not a mapping`);
      const isLast = index === addition.path.length - 1;
      current[key] ??= isLast && "items" in addition ? [] : {};
      current = current[key];
    }
    if ("items" in addition) {
      if (!Array.isArray(current)) throw new Error(`${addition.path.join(".")} is not a list`);
      current.push(...addition.items);
    } else {
      if (!isRecord(current)) throw new Error(`${addition.path.join(".")} is not a mapping`);
      for (const [key, entry] of Object.entries(addition.entries)) {
        if (Object.hasOwn(current, key)) throw new Error(`${key} already exists`);
        current[key] = entry;
      }
    }
  }
  return root;
}

/** コメントを残して足した本文を返す。差し込めない書き方なら投げる。 */
export function addToYamlText(source: string, additions: readonly YamlAddition[]): string {
  if (additions.length === 0) return source;
  const expected = applyYamlAdditions(load(source), additions);
  const eol = source.includes("\r\n") ? "\r\n" : "\n";
  const lines = source.split(/\r?\n/u);
  for (const addition of additions) insert(lines, addition);
  const text = `${lines.join(eol).trimEnd()}${eol}`;
  if (!isDeepStrictEqual(load(text), expected)) {
    throw new Error("the entries cannot be inserted without rewriting the file");
  }
  return text;
}
