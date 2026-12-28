import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { join, resolve } from "node:path";
import type { ParentValidationDefinition } from "../../../src/exec/parent-validation.js";
import type * as GitPointer from "../../../src/shared/git-pointer.js";

// PJR-VFCR: a refusal of Git reaches the processes that are started afterwards through an
// environment variable, which `git-pointer.ts` reads when it is loaded. Each case loads the module
// again to stand for such a process.

const NAME = "SPECDOJO_REFUSED_GIT";
const ROOT = resolve("fixture-root");

async function startProcess(): Promise<typeof GitPointer> {
  vi.resetModules();
  return import("../../../src/shared/git-pointer.js");
}

describe("refusals of Git in child processes", () => {
  beforeEach(() => {
    vi.stubEnv(NAME, undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("refuses nothing and sets no variable before a change is found", async () => {
    const own = await startProcess();
    expect(own.refusedGitReason(ROOT)).toBeUndefined();
    expect(() => own.assertGitNotRefused(ROOT)).not.toThrow();
    expect(process.env[NAME]).toBeUndefined();
  });

  it("passes on a refused root, and a refusal everywhere, with their reasons", async () => {
    const own = await startProcess();
    own.refuseGitIn(ROOT, "pointer changed");
    const child = await startProcess();
    expect(child.refusedGitReason(join(ROOT, "docs"))).toContain("pointer changed");
    expect(child.refusedGitReason(`${ROOT}-other`)).toBeUndefined();

    // What a child finds is added to what it inherited, and reaches its own children.
    child.refuseGitEverywhere("global config changed");
    const grandchild = await startProcess();
    expect(grandchild.refusedGitReason(`${ROOT}-other`)).toContain("global config changed");
    expect(() => grandchild.assertGitNotRefused(ROOT)).toThrow("git was not run in");
  });

  it("passes on a refused common directory", async () => {
    const { readGitPointer, refuseGitInCommonDir } = await startProcess();
    const { commonDir } = readGitPointer(process.cwd());
    expect(commonDir).not.toBe("");
    refuseGitInCommonDir(commonDir, "shared config changed");
    const child = await startProcess();
    expect(child.refusedGitReason(process.cwd())).toContain("shared config changed");
  });

  it.each(["not json", "null", "[]", '{"roots":{}}', '{"roots":{"/a":1},"commonDirs":{}}'])(
    "refuses Git everywhere when the variable holds %s",
    async (value) => {
      vi.stubEnv(NAME, value);
      const child = await startProcess();
      expect(child.refusedGitReason(ROOT)).toContain(NAME);
    },
  );

  it("starts no build, validation or runner process where Git is refused", async () => {
    const own = await startProcess();
    own.refuseGitEverywhere("global config changed");
    const { invokeParentValidation } = await import("../../../src/exec/parent-validation.js");
    const { executeJobCommand } = await import("../../../src/job/job.js");
    const { executeAgent } = await import("../../../src/exec/run/agent.js");

    const definition = { command: process.execPath, args: ["-e", ""] };
    const validation = await invokeParentValidation(
      definition as unknown as ParentValidationDefinition,
      process.cwd(),
    );
    expect(validation).toMatchObject({ exitCode: null });
    expect(validation.error).toContain("global config changed");
    await expect(executeJobCommand("true", process.cwd())).rejects.toThrow("global config changed");
    const agent = await executeAgent(
      `"${process.execPath}" -e ""`,
      "",
      undefined,
      undefined,
      undefined,
      process.cwd(),
      process.env,
    );
    expect(agent).toMatchObject({ result: "failure", exitCode: null });
    expect(agent.stderr).toContain("global config changed");
  });
});
