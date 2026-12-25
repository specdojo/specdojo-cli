// 実時計の「今日」を使うテストは、流している間に暦日が変わると落ちる（UTC の 0 時 = 日本時間の
// 9 時をまたぐ実行など）。子プロセスの CLI も実時計を読むため、時計は止められない。代わりに、
// いまが正午ごろになる固定オフセットのタイムゾーンを fixture の `register_date_timezone` に使い、
// 暦日の境目を前後およそ 11 時間以上遠ざける（PJR-CQJM）。
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

export interface MiddayTimeZone {
  /** `chosenAt` が 12 時台になる IANA タイムゾーン。 */
  timeZone: string;
  /** そのタイムゾーンでの `now` の暦日（YYYY-MM-DD）に `offsetDays` 日を足した日。 */
  today(offsetDays?: number, now?: Date): string;
}

export function middayTimeZone(chosenAt: Date = new Date()): MiddayTimeZone {
  // UTC からのずれ（時間）。-11 から 12 の範囲になる。
  const offset = 12 - chosenAt.getUTCHours();
  // `Etc/GMT` の符号は UTC からのずれと逆になる。
  const timeZone = offset === 0 ? "UTC" : offset > 0 ? `Etc/GMT-${offset}` : `Etc/GMT+${-offset}`;
  return {
    timeZone,
    today(offsetDays = 0, now = new Date()) {
      const local = now.getTime() + offset * HOUR_MS + offsetDays * DAY_MS;
      return new Date(local).toISOString().slice(0, 10);
    },
  };
}
