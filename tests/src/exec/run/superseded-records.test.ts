import { describe, expect, it } from "vitest";
import {
  createPipelineState,
  updatePipelineStage,
  type PipelineState,
} from "../../../../src/exec/pipeline-state.js";
import { closeInterruptedPipelineState } from "../../../../src/exec/run/superseded-records.js";

const AT = "2026-12-22T00:00:00.000Z";
const BEFORE = "2026-12-21T00:00:00.000Z";

function newState(): PipelineState {
  return createPipelineState({ taskId: "PJR-AB12", runId: "PJR-AB12-x", updatedAt: BEFORE });
}

describe("closeInterruptedPipelineState", () => {
  it("fails the stage that was running", () => {
    const state = updatePipelineStage(newState(), "executor", { status: "running" }, BEFORE);
    const closed = closeInterruptedPipelineState(state, AT);
    expect(closed.stages.executor).toMatchObject({ status: "failed", completed_at: AT });
    expect(closed.stages.reporter.status).toBe("pending");
  });

  it("fails the first unfinished stage when the parent stopped between stages", () => {
    const prepared = updatePipelineStage(newState(), "prepare", { status: "succeeded" }, BEFORE);
    expect(closeInterruptedPipelineState(prepared, AT).stages.executor.status).toBe("failed");

    const executed = updatePipelineStage(prepared, "executor", { status: "succeeded" }, BEFORE);
    const reported = updatePipelineStage(executed, "reporter", { status: "succeeded" }, BEFORE);
    expect(closeInterruptedPipelineState(reported, AT).stages.integrate?.status).toBe("failed");
  });

  it("does not change a state that already stopped", () => {
    const state = updatePipelineStage(newState(), "executor", { status: "blocked" }, BEFORE);
    expect(closeInterruptedPipelineState(state, AT)).toBe(state);
  });
});
