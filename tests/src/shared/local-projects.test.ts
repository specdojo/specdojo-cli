import { describe, expect, it } from "vitest";
import { localProjectIds } from "../../../src/shared/local-projects.js";
import type { SpecDojoConfig } from "../../../src/shared/specdojo-config.js";

describe("localProjectIds", () => {
  const config: SpecDojoConfig = {
    version: 1,
    current_project: "second",
    projects: {
      first: { sync: { enabled: true } },
      second: {},
      third: { sync: { enabled: true } },
      disabled: { sync: { enabled: false } },
    },
    external_projects: { "prj-0001": { path: "../absent", project_id: "prj-0001" } },
  };

  it("includes all local projects, independently of current_project and external availability", () => {
    expect(localProjectIds(config)).toEqual(["first", "second", "third", "disabled"]);
  });

  it("limits register checks to projects with sync enabled", () => {
    expect(localProjectIds(config, true)).toEqual(["first", "third"]);
  });

  it("rejects missing configuration instead of silently skipping", () => {
    expect(() => localProjectIds(null)).toThrow("require");
  });
});
