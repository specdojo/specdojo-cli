import { describe, expect, it } from "vitest";
import { middayTimeZone } from "./midday-time-zone.js";

function partsIn(timeZone: string, instant: Date): Record<string, string> {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instant);
  return Object.fromEntries(parts.map((part) => [part.type, part.value]));
}

describe("middayTimeZone", () => {
  const hours = Array.from({ length: 24 }, (_, hour) => hour);

  it.each(hours)("picks a time zone where UTC hour %i falls in the 12 o'clock hour", (hour) => {
    const chosenAt = new Date(Date.UTC(2026, 11, 31, hour, 59, 59));

    const midday = middayTimeZone(chosenAt);

    const local = partsIn(midday.timeZone, chosenAt);
    expect(local.hour).toBe("12");
    // 暦日は Intl が同じタイムゾーンで出す日付と一致する（年末の日付の繰り上がりを含む）。
    expect(midday.today(0, chosenAt)).toBe(`${local.year}-${local.month}-${local.day}`);
  });

  it("keeps the same calendar day for eleven hours before and after", () => {
    const chosenAt = new Date("2026-12-26T19:30:00Z");
    const midday = middayTimeZone(chosenAt);
    const day = midday.today(0, chosenAt);

    for (const hoursAway of [-11, 11]) {
      expect(midday.today(0, new Date(chosenAt.getTime() + hoursAway * 3_600_000))).toBe(day);
    }
  });

  it("adds whole days to the calendar day", () => {
    const chosenAt = new Date("2026-12-31T03:00:00Z");
    const midday = middayTimeZone(chosenAt);

    expect(midday.today(0, chosenAt)).toBe("2026-12-31");
    expect(midday.today(1, chosenAt)).toBe("2027-01-01");
    expect(midday.today(-1, chosenAt)).toBe("2026-12-30");
  });
});
