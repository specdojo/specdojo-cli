import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { dump, load } from "js-yaml";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runGradeAgent } from "../../../src/exec/grade-agent.js";
import * as agentPlan from "../../../src/exec/agent-plan.js";
import { providerSlotPoolPath } from "../../../src/exec/agent-config.js";
import { execLocksDir } from "../../../src/exec/run/lock.js";
import { releaseLock, tryAcquirePoolSlot } from "../../../src/shared/cross-process-lock.js";
import { GRADE_RUN_DOCUMENT, writeGradeRunFixture } from "../../helpers/grade-run-fixture.js";

const originalCwd = process.cwd();
let root: string;
const request = (nickname = "actual-grader", signal?: AbortSignal) => ({
  planPath: GRADE_RUN_DOCUMENT,
  nickname,
  project: "test",
  signal,
});
const tick = () => new Promise<void>((resolve) => setImmediate(resolve));

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "specdojo-grade-capacity-"));
  writeGradeRunFixture(root);
  process.chdir(root);
  const path = ".specdojo/agent-members.yaml";
  const roster = load(readFileSync(path, "utf8")) as { members: Array<Record<string, unknown>> };
  roster.members[0]!.provider = "antigravity";
  roster.members.push({ ...roster.members[0], nickname: "another-agy" });
  roster.members.push({ ...roster.members[0], nickname: "claude", provider: "claude" });
  writeFileSync(path, dump(roster));
  writeFileSync(
    ".specdojo/exec-defaults.yaml",
    dump({ providers: { antigravity: { max_concurrency: 1 } } }),
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  process.chdir(originalCwd);
  rmSync(root, { recursive: true, force: true });
});

describe("grade provider capacity", () => {
  it("shares a provider cap across nicknames while another provider runs", async () => {
    const resolvers: Array<() => void> = [];
    const entered: string[] = [];
    const execute = vi.spyOn(agentPlan, "runAgentPlan").mockImplementation(async (opts) => {
      entered.push(opts.nickname);
      await new Promise<void>((resolve) => resolvers.push(resolve));
      return { actor: opts.nickname, command: "test" };
    });
    const first = runGradeAgent(request());
    const second = runGradeAgent(request("another-agy"));
    const other = runGradeAgent(request("claude"));
    expect(entered).toEqual(["actual-grader", "claude"]);
    resolvers.shift()!();
    resolvers.shift()!();
    await Promise.all([first, other]);
    // The queued grader acquires a slot after the provider's poll interval.
    await vi.waitFor(() => expect(execute).toHaveBeenCalledTimes(3), { timeout: 5000 });
    resolvers.shift()!();
    await second;
    expect(entered).toEqual(["actual-grader", "claude", "another-agy"]);
  });

  it.each([false, true])(
    "cancels a shared slot wait without starting an agent (worktree=%s)",
    async (worktree) => {
      const pool = providerSlotPoolPath(join(root, execLocksDir("execution")), "antigravity");
      const slot = tryAcquirePoolSlot(pool, 1, { actor: "another-exec" })!;
      const execute = vi.spyOn(agentPlan, "runAgentPlan");
      const controller = new AbortController();
      try {
        if (worktree) {
          const gradeRoot = join(root, "grade-worktree");
          mkdirSync(gradeRoot);
          writeGradeRunFixture(gradeRoot);
          for (const name of ["agent-members.yaml", "exec-defaults.yaml"])
            writeFileSync(
              join(gradeRoot, ".specdojo", name),
              readFileSync(join(root, ".specdojo", name)),
            );
          process.chdir(gradeRoot);
        }
        const waiting = runGradeAgent({
          ...request("another-agy", controller.signal),
          capacityExecutionPath: join(root, "execution"),
        });
        await tick();
        controller.abort();
        await expect(waiting).resolves.toMatchObject({ execution: { aborted: true } });
        expect(execute).not.toHaveBeenCalled();
      } finally {
        releaseLock(slot);
      }
    },
  );

  it("releases capacity after a failed agent so a fallback or retry can start", async () => {
    const execute = vi
      .spyOn(agentPlan, "runAgentPlan")
      .mockRejectedValueOnce(new Error("agent failed"))
      .mockResolvedValue({ actor: "another-agy", command: "test" });
    await expect(runGradeAgent(request())).rejects.toThrow("agent failed");
    await expect(runGradeAgent(request("another-agy"))).resolves.toMatchObject({
      actor: "another-agy",
    });
    expect(execute).toHaveBeenCalledTimes(2);
  });
});
