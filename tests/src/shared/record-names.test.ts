import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  compactUtcSeconds,
  dayStartStamp,
  recordName,
  reportStamp,
  writeRecordJson,
} from "../../../src/shared/record-names.js";

const directories: string[] = [];

afterEach(() => {
  for (const directory of directories.splice(0))
    rmSync(directory, { recursive: true, force: true });
});

function temporaryDirectory(): string {
  const directory = mkdtempSync(join(tmpdir(), "specdojo-record-names-"));
  directories.push(directory);
  return directory;
}

describe("compactUtcSeconds and reportStamp", () => {
  it("drop milliseconds and keep the ISO 8601 basic form in seconds", () => {
    expect(compactUtcSeconds("2026-12-05T19:00:32.594Z")).toBe("20261205T190032Z");
    expect(reportStamp("2026-12-05T19:00:32Z")).toBe("20261205T190032Z");
  });

  it("rejects a value that is not a time", () => {
    expect(() => compactUtcSeconds("yesterday")).toThrow(/Invalid UTC time: yesterday/);
  });
});

describe("dayStartStamp", () => {
  it("returns the UTC time at which the day starts in the time zone", () => {
    expect(dayStartStamp("2026-12-06", "Asia/Tokyo")).toBe("20261205T150000Z");
    expect(dayStartStamp("2026-12-06", "UTC")).toBe("20261206T000000Z");
  });

  it("follows daylight saving time", () => {
    expect(dayStartStamp("2026-07-01", "America/New_York")).toBe("20260701T040000Z");
    expect(dayStartStamp("2026-12-01", "America/New_York")).toBe("20261201T050000Z");
  });

  it("rejects a date that is not YYYY-MM-DD", () => {
    expect(() => dayStartStamp("20261206", "UTC")).toThrow(/Invalid date: 20261206/);
  });
});

describe("recordName and writeRecordJson", () => {
  it("names a record <UTC>-<8 hex digits>", () => {
    expect(recordName("2026-12-06T11:54:36.123Z", () => "0a1b2c3d")).toBe(
      "20261206T115436Z-0a1b2c3d",
    );
  });

  it("draws the random part again instead of overwriting an existing record", () => {
    const directory = temporaryDirectory();
    const values = ["aaaaaaaa", "aaaaaaaa", "bbbbbbbb"];
    const next = () => values.shift()!;

    const first = writeRecordJson(directory, "2026-12-06T00:00:00Z", { n: 1 }, next);
    const second = writeRecordJson(
      directory,
      "2026-12-06T00:00:00Z",
      (name: string) => ({ name }),
      next,
    );

    expect(readdirSync(directory).sort()).toEqual([
      "20261206T000000Z-aaaaaaaa.json",
      "20261206T000000Z-bbbbbbbb.json",
    ]);
    expect(JSON.parse(readFileSync(first, "utf8"))).toEqual({ n: 1 });
    expect(JSON.parse(readFileSync(second, "utf8"))).toEqual({ name: "20261206T000000Z-bbbbbbbb" });
  });
});
