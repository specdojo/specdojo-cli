import { resolve } from "node:path";
import type { GradeAgentRuntime } from "../shared/agent-plan.js";
import {
  delay,
  LOCK_POLL_MS,
  releaseLock,
  tryAcquirePoolSlot,
} from "../shared/cross-process-lock.js";
import { specdojoRootDir } from "../shared/specdojo-config.js";
import {
  defaultExecDefaultsPath,
  loadExecDefaultsConfig,
  providerSlotPoolPath,
  resolveMaxConcurrency,
} from "./agent-config.js";
import { resolveAgentMember, runAgentPlan } from "./agent-plan.js";
import { resolveProjectPaths } from "./project.js";
import { loadRosterForExecutionPath } from "./run/agent.js";
import { execLocksDir } from "./run/lock.js";

/** Share provider capacity with exec runs, including fallback graders and slot waits. */
export const runGradeAgent: GradeAgentRuntime["executePlan"] = async (opts) => {
  const paths = resolveProjectPaths({ project: opts.project });
  const member = resolveAgentMember(loadRosterForExecutionPath(paths.executionPath), opts.nickname);
  if ("error" in member) throw new Error(member.error);
  const defaults = loadExecDefaultsConfig(
    opts.execDefaultsPath ?? defaultExecDefaultsPath(),
    paths.executionPath,
  );
  const provider = member.member.provider;
  const cap = resolveMaxConcurrency(defaults, provider);
  const aborted = () => ({
    actor: opts.nickname,
    command: "",
    execution: {
      result: "failure" as const,
      exitCode: null,
      stdout: "",
      stderr: "",
      aborted: true as const,
    },
  });
  if (opts.signal?.aborted) return aborted();
  if (!provider || cap === undefined) return runAgentPlan(opts);
  const pool = providerSlotPoolPath(
    resolve(specdojoRootDir(), execLocksDir(opts.capacityExecutionPath ?? paths.executionPath)),
    provider,
  );
  let waiting = false;
  while (!opts.signal?.aborted) {
    const slot = tryAcquirePoolSlot(pool, cap, { actor: opts.nickname, label: "grade" });
    if (slot) {
      try {
        return await runAgentPlan(opts);
      } finally {
        releaseLock(slot);
      }
    }
    if (!waiting) {
      process.stdout.write(
        `grade run: waiting for ${provider} capacity (max_concurrency: ${cap})\n`,
      );
      waiting = true;
    }
    await delay(LOCK_POLL_MS);
  }
  return aborted();
};
