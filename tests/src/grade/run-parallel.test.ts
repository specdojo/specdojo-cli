import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dump, load } from "js-yaml";
import * as application from "../../../src/grade/apply.js";
import * as commits from "../../../src/grade/commit.js";
import { runGrade } from "../../../src/grade/run.js";
import { readGradeResultForDocument } from "../../../src/grade/result.js";
import type { GradeAgentRuntime } from "../../../src/shared/agent-plan.js";
import {
  GRADE_RUN_DOCUMENT,
  GRADE_RUN_MARKERS,
  writeGradeRunFixture,
} from "../../helpers/grade-run-fixture.js";

const originalCwd = process.cwd();
let root: string;
let paths: string[];
const success = (actor: string) => ({
  actor,
  command: "test",
  execution: { result: "success" as const, exitCode: 0, stdout: GRADE_RUN_MARKERS, stderr: "" },
});
const executePlan = vi.fn<GradeAgentRuntime["executePlan"]>();
const runtime: GradeAgentRuntime = {
  resolveActor: ({ by }) => by ?? "actual-grader",
  executePlan,
};
const request = () => ({
  target: "kata" as const,
  project: "test",
  paths,
  runId: "parallel",
  parallel: 3,
  by: ["actual-grader", "second-grader", "third-grader"],
});
const tick = () => new Promise<void>((resolve) => setImmediate(resolve));

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "specdojo-grade-parallel-"));
  writeGradeRunFixture(root);
  process.chdir(root);
  const content = readFileSync(GRADE_RUN_DOCUMENT, "utf8");
  paths = Array.from({ length: 7 }, (_, index) => {
    const path = `docs/ja/specdojo/rulebooks/parallel-${index}-rulebook.md`;
    writeFileSync(path, content.replace("test:example-rulebook", `test:parallel-${index}`));
    return path;
  });
  const rosterPath = ".specdojo/agent-members.yaml";
  const roster = load(readFileSync(rosterPath, "utf8")) as {
    members: Array<Record<string, unknown>>;
  };
  for (const nickname of ["second-grader", "third-grader", "backup"])
    roster.members.push({ ...roster.members[0], nickname });
  writeFileSync(rosterPath, dump(roster));
  executePlan.mockReset();
  executePlan.mockImplementation(async ({ nickname }) => success(nickname));
});
afterEach(() => {
  vi.restoreAllMocks();
  process.chdir(originalCwd);
  rmSync(root, { recursive: true, force: true });
});

describe("parallel grade workers", () => {
  it("reruns an unreadable output in its own worker without stopping the others (PJR-3AZS)", async () => {
    const unreadable = new Set([paths[0]]);
    executePlan.mockImplementation(async ({ nickname, planPath }) => {
      const subject = paths.find((path) => readFileSync(planPath, "utf8").includes(path));
      if (subject && unreadable.delete(subject))
        return { ...success(nickname), execution: { ...success(nickname).execution, stdout: "" } };
      return success(nickname);
    });
    const result = await runGrade(request(), runtime);
    expect(result.documents.every((document) => document.status === "complete")).toBe(true);
    expect(result.documents.filter((document) => document.retries)).toEqual([
      expect.objectContaining({ path: paths[0], retries: [expect.anything()] }),
    ]);
    expect(executePlan).toHaveBeenCalledTimes(paths.length + 1);
  });

  it("preserves one-at-a-time evaluation when neither parallelism nor a grader pool is specified", async () => {
    let active = 0;
    let peak = 0;
    executePlan.mockImplementation(async ({ nickname }) => {
      peak = Math.max(peak, ++active);
      await tick();
      active -= 1;
      return success(nickname);
    });
    await runGrade({ ...request(), parallel: undefined, by: "actual-grader" }, runtime);
    expect(peak).toBe(1);
    expect(executePlan).toHaveBeenCalledTimes(paths.length);
  });

  it.each([false, true])(
    "overlaps only evaluations and serializes writes (commit=%s)",
    async (commit) => {
      let active = 0;
      let peak = 0;
      let release!: () => void;
      const started: string[] = [];
      const barrier = new Promise<void>((resolve) => {
        release = resolve;
      });
      executePlan.mockImplementation(async ({ nickname }) => {
        started.push(nickname);
        peak = Math.max(peak, ++active);
        if (started.length === 3) release();
        await barrier;
        await tick();
        active -= 1;
        return success(nickname);
      });
      const realApply = application.applyGradeSubmission;
      let writing = 0;
      let writePeak = 0;
      vi.spyOn(application, "applyGradeSubmission").mockImplementation(async (opts) => {
        writePeak = Math.max(writePeak, ++writing);
        await tick();
        try {
          return await realApply(opts);
        } finally {
          writing -= 1;
        }
      });
      const commitSpy = vi.spyOn(commits, "commitGradePaths").mockImplementation(async () => {
        writePeak = Math.max(writePeak, ++writing);
        await tick();
        writing -= 1;
        return undefined;
      });

      const result = await runGrade({ ...request(), commit }, runtime);

      expect(started.slice(0, 3)).toEqual(request().by);
      expect(peak).toBe(3);
      expect(writePeak).toBe(1);
      expect(commitSpy).toHaveBeenCalledTimes(commit ? paths.length : 0);
      expect(result.documents.every((doc) => doc.status === "complete")).toBe(true);
      executePlan.mockClear();
      await runGrade({ ...request(), commit }, runtime);
      expect(executePlan).not.toHaveBeenCalled();
    },
  );

  it("uses repeated --by entries as worker slots and validates parallelism", async () => {
    const started: string[] = [];
    executePlan.mockImplementation(async ({ nickname }) => {
      started.push(nickname);
      return success(nickname);
    });
    await runGrade(
      {
        ...request(),
        parallel: undefined,
        by: ["actual-grader", "actual-grader", "second-grader"],
      },
      runtime,
    );
    expect(started.slice(0, 3)).toEqual(["actual-grader", "actual-grader", "second-grader"]);
    await expect(runGrade({ ...request(), parallel: 2 }, runtime)).rejects.toThrow(/--parallel/);
    await expect(runGrade({ ...request(), parallel: 0 }, runtime)).rejects.toThrow(/--parallel/);
    expect(executePlan).toHaveBeenCalledTimes(paths.length);
  });

  it.each([
    ["SIGINT", 3, 5],
    ["exec stop", 5, 3],
    ["SIGINT", 3, undefined],
  ] as const)(
    "aborts active workers on %s and resumes only remaining documents (parallel %s -> %s)",
    async (stop, initialParallel, resumedParallel) => {
      const first = paths[0]!;
      let pendingStop = false;
      let completed = false;
      const stoppedRuntime = {
        ...runtime,
        watchStop: () => ({
          pending: () => (pendingStop ? "exec stop: pause" : undefined),
          finish: () => undefined,
          unregister: () => undefined,
        }),
      };
      executePlan.mockImplementation(async ({ nickname, signal, planPath }) => {
        if (readFileSync(planPath, "utf8").includes(first)) return success(nickname);
        await new Promise<void>((resolve) => {
          const poll = setInterval(() => {
            if (!readGradeResultForDocument({ documentPath: first, project: "test" })) return;
            completed = true;
            clearInterval(poll);
            resolve();
          }, 5);
        });
        if (stop === "SIGINT") {
          if (!signal?.aborted) process.emit("SIGINT");
        } else pendingStop = true;
        if (!signal?.aborted)
          await new Promise<void>((resolve) =>
            signal?.addEventListener("abort", () => resolve(), { once: true }),
          );
        return {
          ...success(nickname),
          execution: { result: "failure", exitCode: null, stdout: "", stderr: "", aborted: true },
        };
      });
      await expect(
        runGrade({ ...request(), parallel: initialParallel }, stoppedRuntime),
      ).rejects.toMatchObject({
        exitCode: 76,
        summary: { graded: 1, remaining: paths.slice(1) },
      });
      expect(completed).toBe(true);
      expect(executePlan.mock.calls.length).toBeLessThan(paths.length);
      const state = JSON.parse(
        readFileSync("execution/grade/generated/runs/parallel/run.json", "utf8"),
      );
      expect(
        state.documents.slice(1).every((doc: { status: string }) => doc.status === "pending"),
      ).toBe(true);
      pendingStop = false;
      executePlan.mockReset();
      await expect(
        runGrade(
          {
            ...request(),
            parallel: resumedParallel,
            by: ["actual-grader", "third-grader", "second-grader"],
          },
          stoppedRuntime,
        ),
      ).rejects.toThrow(/Run configuration changed/);
      expect(executePlan).not.toHaveBeenCalled();
      let active = 0;
      let peak = 0;
      executePlan.mockImplementation(async ({ nickname, planPath }) => {
        expect(readFileSync(planPath, "utf8")).not.toContain(first);
        peak = Math.max(peak, ++active);
        await tick();
        active -= 1;
        return success(nickname);
      });
      const result = await runGrade({ ...request(), parallel: resumedParallel }, stoppedRuntime);
      expect(executePlan).toHaveBeenCalledTimes(paths.length - 1);
      expect(peak).toBe(resumedParallel ?? request().by.length);
      expect(result.documents.every((doc) => doc.status === "complete")).toBe(true);
    },
  );

  it("switches only the rate-limited worker to fallback and records its actual actor", async () => {
    executePlan.mockImplementation(async ({ nickname }) =>
      nickname === "second-grader"
        ? {
            ...success(nickname),
            execution: { result: "rate_limit", exitCode: 1, stdout: "", stderr: "limit" },
          }
        : success(nickname),
    );
    const result = await runGrade({ ...request(), fallbackBy: "backup" }, runtime);
    expect(result.documents.some((doc) => doc.actor === "backup")).toBe(true);
    expect(result.documents.some((doc) => doc.actor === "actual-grader")).toBe(true);
    expect(result.documents.some((doc) => doc.actor === "third-grader")).toBe(true);
    expect(
      executePlan.mock.calls.filter(([input]) => input.nickname === "second-grader"),
    ).toHaveLength(1);
    await expect(
      runGrade({ ...request(), runId: "invalid-fallback", fallbackBy: "third-grader" }, runtime),
    ).rejects.toThrow(/must differ/);
  });

  it("drains other workers before releasing the run lock after a rate limit", async () => {
    let release!: () => void;
    const barrier = new Promise<void>((resolve) => {
      release = resolve;
    });
    let started = 0;
    executePlan.mockImplementation(async ({ nickname }) => {
      if (++started === 3) release();
      await barrier;
      if (nickname === "second-grader") {
        return {
          ...success(nickname),
          execution: { result: "rate_limit", exitCode: 1, stdout: "", stderr: "limit" },
        };
      }
      await tick();
      return success(nickname);
    });
    await expect(runGrade(request(), runtime)).rejects.toMatchObject({ exitCode: 75 });
    expect(executePlan).toHaveBeenCalledTimes(3);
    expect(
      paths.filter((path) => readGradeResultForDocument({ documentPath: path, project: "test" })),
    ).toHaveLength(2);
  });
});
