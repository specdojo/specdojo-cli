// 見張りの event の置き場（PJR-NKM7）: `execution/watch/events/<UTC>-<乱数>[-<連番>].json` に
// 1 件ずつ置く。連番は同じ秒の中で書いた順（1 件目は付けず、2 件目から `-2`, `-3` …）で、
// 読むときは時刻・連番・乱数の順に並べる。1 回に書く複数の event は同じ乱数を使う。
// PJR-NKM7 より前の追記の記録（`execution/watch/watch-events.jsonl`）も、新しい event より前の記録として読む。
import {
  closeSync,
  existsSync,
  openSync,
  readdirSync,
  readFileSync,
  readSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { ensureDir } from "../shared/fs.js";
import { recordJson } from "../shared/record-paths.js";
import { randomHex } from "../shared/random.js";
import { compactUtcSeconds } from "../shared/record-names.js";

const EVENT_FILE = /^(\d{8}T\d{6}Z)-([0-9a-f]{8})(?:-(\d+))?\.json$/;

export function watchEventsDirectory(executionPath: string): string {
  return join(executionPath, "watch", "events");
}

/** PJR-NKM7 より前の追記の記録。新しく書く event はここへ足さない。 */
export function watchEventsLogPath(executionPath: string): string {
  return join(executionPath, "watch", "watch-events.jsonl");
}

/**
 * 読んだ event の塊。`source` は警告に添える置き場。昔の記録の `text` は 1 行 1 件の JSON、
 * 新しい置き場（`single`）の `text` はファイル全体で 1 件の JSON（整形して複数行でもよい）。
 */
export type WatchEventChunk = { source: string; text: string; single?: boolean };

/** 読み終えた位置。昔の記録はバイト位置、新しい置き場は読んだファイル名で覚える。 */
export type WatchEventCursor = { legacyOffset: number; seen: ReadonlySet<string> };

function compareEventFiles(a: string, b: string): number {
  const left = EVENT_FILE.exec(a);
  const right = EVENT_FILE.exec(b);
  if (!left || !right) return a.localeCompare(b);
  return (
    left[1]!.localeCompare(right[1]!) ||
    Number(left[3] ?? "1") - Number(right[3] ?? "1") ||
    left[2]!.localeCompare(right[2]!)
  );
}

/** 新しい置き場の event のファイル名を、書いた順（時刻・連番・乱数）に並べて返す。 */
export function listWatchEventFiles(executionPath: string): string[] {
  const directory = watchEventsDirectory(executionPath);
  if (!existsSync(directory)) return [];
  return readdirSync(directory)
    .filter((name) => EVENT_FILE.test(name))
    .sort(compareEventFiles);
}

/**
 * event を 1 件ずつのファイルに書く。並びは `lines` の順を保つ。書いたファイルのパスを返す。
 * `ts` が無い、または時刻でない event は書かずに失敗する。
 */
export function writeWatchEvents(
  executionPath: string,
  lines: readonly { ts: string }[],
  makeRandomHex: (bytes: number) => string = randomHex,
): string[] {
  if (lines.length === 0) return [];
  const directory = watchEventsDirectory(executionPath);
  ensureDir(directory);
  // 同じ秒に既にある event の連番の最大。新しい event はその後ろに並べる。
  const lastSequence = new Map<string, number>();
  for (const name of listWatchEventFiles(executionPath)) {
    const match = EVENT_FILE.exec(name)!;
    const sequence = Number(match[3] ?? "1");
    lastSequence.set(match[1]!, Math.max(lastSequence.get(match[1]!) ?? 0, sequence));
  }
  for (let attempt = 0; attempt < 16; attempt += 1) {
    const random = makeRandomHex(4);
    const sequences = new Map(lastSequence);
    const names = lines.map((line) => {
      const utc = compactUtcSeconds(line.ts);
      const sequence = (sequences.get(utc) ?? 0) + 1;
      sequences.set(utc, sequence);
      return `${utc}-${random}${sequence === 1 ? "" : `-${sequence}`}.json`;
    });
    if (names.some((name) => existsSync(join(directory, name)))) continue;
    const written: string[] = [];
    lines.forEach((line, index) => {
      const path = join(directory, names[index]!);
      // `detail`・`basis.excerpt` の絶対パスは印へ置き換える（PJR-J6YD）。
      writeFileSync(path, recordJson(line, null), { encoding: "utf8", flag: "wx" });
      written.push(path);
    });
    return written;
  }
  throw new Error(`Could not choose an unused watch event name in ${directory}`);
}

/**
 * 昔の追記の記録を `offset` から読む。最後の行が書きかけなら読まずに位置を残す。
 * 記録が短くなっていれば（作り直された）、先頭から読み直す。
 */
export function readLegacyWatchLogFrom(
  path: string,
  offset: number,
): { text: string; offset: number } {
  if (!existsSync(path)) return { text: "", offset: 0 };
  const size = statSync(path).size;
  const start = size < offset ? 0 : offset;
  if (size === start) return { text: "", offset: start };
  const buffer = Buffer.alloc(size - start);
  const fd = openSync(path, "r");
  try {
    readSync(fd, buffer, 0, buffer.length, start);
  } finally {
    closeSync(fd);
  }
  const lastNewline = buffer.lastIndexOf(0x0a);
  if (lastNewline < 0) return { text: "", offset: start };
  return {
    text: buffer.subarray(0, lastNewline + 1).toString("utf8"),
    offset: start + lastNewline + 1,
  };
}

/**
 * `cursor` から後ろの event を読む。`cursor` を省くと全部を読む。昔の記録を先に、新しい置き場を
 * 書いた順に返す。
 */
export function readWatchEventChunks(
  executionPath: string,
  cursor: WatchEventCursor = { legacyOffset: 0, seen: new Set() },
): { chunks: WatchEventChunk[]; cursor: WatchEventCursor } {
  const chunks: WatchEventChunk[] = [];
  const legacyPath = watchEventsLogPath(executionPath);
  const legacy = readLegacyWatchLogFrom(legacyPath, cursor.legacyOffset);
  if (legacy.text) chunks.push({ source: legacyPath, text: legacy.text });
  const seen = new Set(cursor.seen);
  const directory = watchEventsDirectory(executionPath);
  for (const name of listWatchEventFiles(executionPath)) {
    if (seen.has(name)) continue;
    const path = join(directory, name);
    const text = readFileSync(path, "utf8");
    // 書きかけ（改行で終わらない）のファイルは次に読む。
    if (!text.endsWith("\n")) continue;
    seen.add(name);
    chunks.push({ source: path, text, single: true });
  }
  return { chunks, cursor: { legacyOffset: legacy.offset, seen } };
}

/** 今ある event の終わり。待ち始めた位置として使う。 */
export function watchEventCursor(executionPath: string): WatchEventCursor {
  const legacyPath = watchEventsLogPath(executionPath);
  return {
    legacyOffset: existsSync(legacyPath) ? statSync(legacyPath).size : 0,
    seen: new Set(listWatchEventFiles(executionPath)),
  };
}
