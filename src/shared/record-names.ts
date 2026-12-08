// 実行記録と同じ規則の記録の名前（PJR-NKM7）: 項目ごとのディレクトリの下に `<UTC>-<乱数>`。
// 時刻は ISO 8601 の基本形式で秒まで（`20261205T190032Z`）、乱数は 16 進 8 桁。
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ensureDir } from "./fs.js";
import { randomHex } from "./random.js";

/** `<UTC>-<乱数 8 桁>` の名前。拡張子は付けない。 */
export const RECORD_NAME = /^\d{8}T\d{6}Z-[0-9a-f]{8}$/;

/** ISO 8601 の基本形式で秒までの UTC（`20261205T190032Z`）。ミリ秒は切り捨てる。 */
export function compactUtcSeconds(iso: string): string {
  const time = new Date(iso);
  if (!Number.isFinite(time.getTime())) throw new Error(`Invalid UTC time: ${iso}`);
  return time
    .toISOString()
    .replace(/\.\d{3}Z$/, "Z")
    .replace(/[-:]/g, "");
}

/**
 * reports の名前と文書 id に使う時刻（`<種類>-<UTC>.md`）。ミリ秒は付けない。
 * 文書 id は同じ時刻を小文字にしたもの（`<種類>-report-20261205t190032z`）。
 */
export function reportStamp(iso: string): string {
  return compactUtcSeconds(iso);
}

/**
 * `timeZone` の暦日 `date`（`YYYY-MM-DD`）が始まる時刻の UTC（`20261205T150000Z`）。
 * 日ごとに書き直す報告（watch-scan の朝報告）の名前に使う。
 */
export function dayStartStamp(date: string, timeZone: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) throw new Error(`Invalid date: ${date}`);
  const midnightUtc = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  // その日の 0 時の UTC との差（時間帯のずれ）を、その時刻での時間帯の表記から求める。
  const offsetAt = (time: number): number => {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).formatToParts(new Date(time));
    const value = (type: string): number =>
      Number(parts.find((part) => part.type === type)?.value ?? "0");
    const local = Date.UTC(
      value("year"),
      value("month") - 1,
      value("day"),
      value("hour"),
      value("minute"),
      value("second"),
    );
    return local - time;
  };
  let start = midnightUtc - offsetAt(midnightUtc);
  start = midnightUtc - offsetAt(start);
  return compactUtcSeconds(new Date(start).toISOString());
}

/** `<UTC>-<乱数 8 桁>` を返す。 */
export function recordName(
  iso: string,
  makeRandomHex: (bytes: number) => string = randomHex,
): string {
  return `${compactUtcSeconds(iso)}-${makeRandomHex(4)}`;
}

/**
 * `directory/<UTC>-<乱数>.json` に JSON を書く。同じ名前が既にあれば乱数を引き直し、
 * 既存の記録を上書きしない。`data` に関数を渡すと、選んだ名前（拡張子なし）から中身を作る。
 * 書いたファイルのパスを返す。
 */
export function writeRecordJson(
  directory: string,
  iso: string,
  data: unknown,
  makeRandomHex: (bytes: number) => string = randomHex,
): string {
  ensureDir(directory);
  for (let attempt = 0; attempt < 16; attempt += 1) {
    const name = recordName(iso, makeRandomHex);
    const path = join(directory, `${name}.json`);
    if (existsSync(path)) continue;
    const content = typeof data === "function" ? (data as (name: string) => unknown)(name) : data;
    try {
      writeFileSync(path, JSON.stringify(content, null, 2) + "\n", {
        encoding: "utf8",
        flag: "wx",
      });
      return path;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "EEXIST") continue;
      throw error;
    }
  }
  throw new Error(`Could not choose an unused record name in ${directory}`);
}
