import { EventEmitter } from "node:events";
import { describe, expect, it } from "vitest";
import { GradeRunInterruption } from "../../../src/grade/interruption.js";
import type { GradeStopWatch } from "../../../src/shared/agent-plan.js";

function setup(stopWatch?: GradeStopWatch) {
  const signals = new EventEmitter();
  const exits: number[] = [];
  const interruption = new GradeRunInterruption(stopWatch, {
    signals,
    exit: (code) => exits.push(code),
    write: () => undefined,
  });
  interruption.install();
  return { signals, exits, interruption };
}

describe("GradeRunInterruption", () => {
  it("reports the first signal as the stop reason and aborts the agent signal", () => {
    const { signals, exits, interruption } = setup();

    signals.emit("SIGTERM");

    expect(interruption.stopReason()).toBe("SIGTERM");
    expect(interruption.signal.aborted).toBe(true);
    expect(exits).toEqual([]);
  });

  it("exits with 128 + the signal number on the second signal", () => {
    const { signals, exits } = setup();

    signals.emit("SIGINT");
    signals.emit("SIGINT");

    expect(exits).toEqual([130]);
  });

  it("lets a critical section finish before the second signal exits", async () => {
    const { signals, exits, interruption } = setup();
    signals.emit("SIGTERM");
    const seen: number[][] = [];

    await interruption.critical(async () => {
      signals.emit("SIGTERM");
      seen.push([...exits]);
    });

    expect(seen).toEqual([[]]);
    expect(exits).toEqual([143]);
  });

  it("falls back to an exec stop request and stops listening after dispose", () => {
    let unregistered = false;
    const stopWatch: GradeStopWatch = {
      pending: () => "exec stop (grade run night): pause",
      finish: () => undefined,
      unregister: () => {
        unregistered = true;
      },
    };
    const { signals, interruption } = setup(stopWatch);

    expect(interruption.stopReason()).toBe("exec stop (grade run night): pause");
    expect(interruption.signal.aborted).toBe(true);
    interruption.dispose();

    expect(signals.listenerCount("SIGTERM")).toBe(0);
    expect(signals.listenerCount("SIGINT")).toBe(0);
    expect(unregistered).toBe(true);
  });
});
