import { vi } from "vitest";

/**
 * 実行した環境の時間帯を `name` に見せ、テストを動かす機械の時間帯に結果が左右されないようにする。
 * `TZ` は worker thread では効かないため使わない。`vi.restoreAllMocks()` で元に戻る。
 */
export function stubHostTimeZone(name: string | undefined): void {
  vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockReturnValue({
    timeZone: name,
  } as Intl.ResolvedDateTimeFormatOptions);
}
