import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  LIST_HISTORICAL_EVENTS_COMMAND,
  summarizeHistoricalEventWarnings,
  validateAll,
} from "../../../../src/exec/schedule/schedule.js";
import { dump } from "../../../../src/shared/yaml.js";

describe("summarizeHistoricalEventWarnings", () => {
  it("returns null when no event is outside the current schedule", () => {
    expect(summarizeHistoricalEventWarnings([])).toBeNull();
  });

  it("states the event count, task count, a few sorted examples and the listing command", () => {
    const events = ["T-D", "T-B", "T-A", "T-C", "T-A"].map((taskId, index) => ({
      file: `e${index}.json`,
      taskId,
    }));

    expect(summarizeHistoricalEventWarnings(events)).toBe(
      "5 historical event(s) of 4 task(s) not found in current sch-*.yaml will be ignored " +
        "when building state (e.g. T-A, T-B, T-C, +1 more). " +
        `List all: ${LIST_HISTORICAL_EVENTS_COMMAND}`,
    );
  });

  it("omits the remainder when every task fits in the examples", () => {
    const warning = summarizeHistoricalEventWarnings([{ file: "e.json", taskId: "T-A" }]);

    expect(warning).toContain("1 historical event(s) of 1 task(s)");
    expect(warning).toContain("(e.g. T-A).");
  });
});

describe("validateAll historical event warnings", () => {
  let root: string;
  let schedulePath: string;
  let eventsDir: string;

  function writeEvent(name: string, taskId: string): void {
    const event = {
      v: 1,
      ts: "2026-12-01T00:00:00Z",
      type: "note",
      task_id: taskId,
      by: "DEV",
      msg: "note",
    };
    writeFileSync(join(eventsDir, name), JSON.stringify(event), "utf8");
  }

  function historicalWarnings(listHistoricalEvents?: boolean): string[] {
    const options = listHistoricalEvents === undefined ? {} : { listHistoricalEvents };
    return validateAll(schedulePath, options).warnings.filter((warning) =>
      warning.includes("historical event"),
    );
  }

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "specdojo-historical-events-"));
    schedulePath = join(root, "schedule");
    const executionPath = join(root, "execution");
    eventsDir = join(executionPath, "exec", "events");
    mkdirSync(schedulePath, { recursive: true });
    mkdirSync(eventsDir, { recursive: true });
    writeFileSync(
      join(schedulePath, "sch-track-launch.yaml"),
      dump({
        kind: "track",
        track: "launch",
        tasks: [{ id: "T-LAUNCH-KEEP", duration_days: 1, depends_on: [] }],
      }),
      "utf8",
    );
    vi.stubEnv("SPECDOJO_SCHEDULE_PATH", schedulePath);
    vi.stubEnv("SPECDOJO_EXECUTION_PATH", executionPath);
    writeEvent("a.json", "T-LAUNCH-KEEP");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true });
  });

  it("reports ignored historical events as one summary line by default", () => {
    writeEvent("b.json", "T-OLD-1");
    writeEvent("c.json", "T-OLD-1");
    writeEvent("d.json", "T-OLD-2");

    expect(historicalWarnings()).toEqual([
      "3 historical event(s) of 2 task(s) not found in current sch-*.yaml will be ignored " +
        `when building state (e.g. T-OLD-1, T-OLD-2). List all: ${LIST_HISTORICAL_EVENTS_COMMAND}`,
    ]);
  });

  it("lists each ignored event when listHistoricalEvents is set", () => {
    writeEvent("b.json", "T-OLD-1");
    writeEvent("c.json", "T-OLD-2");

    const warnings = historicalWarnings(true);

    expect(warnings).toHaveLength(2);
    expect(warnings.join("\n")).toContain(
      "task_id T-OLD-1 not found in current sch-*.yaml; " +
        "the historical event will be ignored when building state",
    );
  });

  it("emits no historical event warning when every event is scheduled", () => {
    expect(historicalWarnings()).toEqual([]);
  });
});
