import type * as ChildProcess from "node:child_process";
import { spawnSync } from "node:child_process";
import { expect, it, vi } from "vitest";
import { RECORDED_BY_RUNNER_FLAG } from "../../../../src/exec/completion-owner.js";
import { spawnComplete } from "../../../../src/exec/run/mode-shared.js";

vi.mock("node:child_process", async (importOriginal) => ({
  ...(await importOriginal<typeof ChildProcess>()),
  spawnSync: vi.fn(() => ({ status: 0 })),
}));

// runner の自動の記録は、担当の照合から外す印を付けて起動する（PJR-NM1Q）。
it("marks the completion that the runner records", () => {
  vi.mocked(spawnSync).mockClear();
  spawnComplete("test", "T-TEST-alpha-010", "worker");

  const invocation = JSON.stringify(vi.mocked(spawnSync).mock.calls.at(-1));
  expect(invocation).toContain("auto-complete");
  expect(invocation).toContain(RECORDED_BY_RUNNER_FLAG);
});
