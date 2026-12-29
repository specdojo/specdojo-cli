import { afterEach, describe, expect, it, vi } from "vitest";
import {
  classifyHostTimeZone,
  detectHostTimeZone,
  devcontainerTimeZone,
  formatTimeZoneReport,
} from "../../../src/shared/host-time-zone.js";
import type { SpecDojoConfig } from "../../../src/shared/specdojo-config.js";
import { stubHostTimeZone } from "../../helpers/host-time-zone.js";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("classifyHostTimeZone", () => {
  it.each(["Asia/Tokyo", "Europe/London", "America/Argentina/Buenos_Aires", "Etc/GMT-9"])(
    "uses the IANA name %s",
    (name) => {
      expect(classifyHostTimeZone(name)).toEqual({ status: "zone", timeZone: name });
    },
  );

  it.each(["UTC", "Etc/UTC", "GMT", "Etc/GMT", "Etc/GMT+0"])("sets %s apart as UTC", (name) => {
    expect(classifyHostTimeZone(name)).toEqual({ status: "utc" });
  });

  it.each([undefined, "", "Not/AZone", "+09:00", "Etc/Unknown", "$(date)"])(
    "does not use %j",
    (name) => {
      expect(classifyHostTimeZone(name)).toEqual({ status: "unknown" });
    },
  );

  it.each([
    ["Asia/Calcutta", "Asia/Kolkata"],
    ["Europe/Kiev", "Europe/Kyiv"],
  ])("replaces the old name %s that Debian may not have", (old, current) => {
    expect(classifyHostTimeZone(old)).toEqual({ status: "zone", timeZone: current });
  });
});

describe("detectHostTimeZone", () => {
  it("does not throw when the time zone cannot be read", () => {
    vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockImplementation(() => {
      throw new Error("no time zone");
    });

    expect(detectHostTimeZone()).toEqual({ status: "unknown" });
  });
});

describe("devcontainerTimeZone", () => {
  const withZone = (zone: unknown) =>
    ({
      current_project: "p",
      projects: { p: { run: { register_date_timezone: zone } } },
    }) as unknown as SpecDojoConfig;

  it.each<[string, SpecDojoConfig | null, object]>([
    ["no config", null, { status: "zone", timeZone: "Asia/Tokyo" }],
    [
      "no project",
      { version: 1, projects: {} } as SpecDojoConfig,
      { status: "zone", timeZone: "Asia/Tokyo" },
    ],
    [
      "a configured value",
      withZone("Europe/Paris"),
      { status: "configured", timeZone: "Europe/Paris" },
    ],
    ["a project without the setting", withZone(undefined), { status: "unset" }],
    ["an invalid setting", withZone("Not/AZone"), { status: "unset" }],
    ["a setting that is not a string", withZone(9), { status: "unset" }],
  ])("follows the register dates with %s", (_name, config, expected) => {
    stubHostTimeZone("Asia/Tokyo");

    expect(devcontainerTimeZone(config)).toEqual(expected);
  });
});

describe("formatTimeZoneReport", () => {
  it("shows the value and where to change it", () => {
    const report = formatTimeZoneReport({
      decision: { status: "zone", timeZone: "Asia/Tokyo" },
      project: "prj-0001",
      devcontainer: "created",
      locale: "en",
    });

    expect(report).toContain("Time zone: Asia/Tokyo");
    expect(report).toContain("projects.prj-0001.run.register_date_timezone");
    expect(report).toContain("containerEnv.TZ in .devcontainer/devcontainer.json");
  });

  it("warns that UTC may be the time zone of a container", () => {
    const report = formatTimeZoneReport({ decision: { status: "utc" }, project: "prj-0001" });

    expect(report).toContain("実行した環境が UTC のため");
    expect(report).toContain("コンテナの中");
  });
});
