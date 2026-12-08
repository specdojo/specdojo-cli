import { rmSync } from "node:fs";
import { resolve } from "node:path";
import type { GradeStopSummary, GradeStopWatch } from "../shared/agent-plan.js";
import { getProjectExecutionPath, loadConfig } from "../shared/specdojo-config.js";
import {
  EXEC_QUEUE_ID_ENV,
  acknowledgeStopRequest,
  describeStopTarget,
  discardStaleStopRequests,
  findApplicableStopRequest,
  finishStopRequest,
  registerAutoRun,
  stopRequestPath,
  type AutoRunMarker,
  type StopRequest,
} from "./stop-request.js";

/**
 * `exec stop` for `grade run` (PJR-GWQJ). The run registers a `grade` marker so that
 * `exec stop --grade <run-id>` and, inside an exec queue, `exec stop --queue <id>` reach it. A
 * project or track request stays with exec run --auto / exec cycle.
 */
export function watchGradeStop(opts: {
  repoRoot: string;
  project: string;
  runId: string;
  write?: (line: string) => void;
}): GradeStopWatch {
  const write = opts.write ?? ((line: string) => process.stdout.write(line));
  const project = loadConfig().config?.projects[opts.project];
  if (!project) throw new Error(`Unknown project: ${opts.project}`);
  // Absolute: a worktree run changes the working directory, and exec stop writes in repoRoot.
  const executionPath = resolve(opts.repoRoot, getProjectExecutionPath(project));
  const queueId = process.env[EXEC_QUEUE_ID_ENV];
  const marker: AutoRunMarker = {
    version: 1,
    pid: process.pid,
    command: "grade",
    // The process start, so a request made while the run prepares still applies.
    started_at: new Date(Date.now() - process.uptime() * 1000).toISOString(),
    loop: false,
    grade_run_id: opts.runId,
    ...(queueId ? { queue_id: queueId } : {}),
  };
  for (const stale of discardStaleStopRequests(executionPath, marker)) {
    write(
      `grade run: WARN: discarded a stop request for ${describeStopTarget(stale.target)} ` +
        `left from an earlier run (requested at ${stale.requested_at})\n`,
    );
  }
  const removeMarker = registerAutoRun(executionPath, marker);
  let current: StopRequest | undefined;
  return {
    pending: () => {
      const request = findApplicableStopRequest(executionPath, marker);
      if (request && !current) {
        current = acknowledgeStopRequest(executionPath, request, marker.pid, []);
      }
      if (!request) current = undefined;
      return request
        ? `exec stop (${describeStopTarget(request.target)}): ${request.message}`
        : undefined;
    },
    finish: (summary: GradeStopSummary, record: boolean) => {
      // Queue requests are finished by the queue runner, which owns them.
      if (current?.target.kind === "queue") return undefined;
      const request: StopRequest = current ?? {
        version: 1,
        target: { kind: "grade", runId: opts.runId },
        message: summary.reason,
        requested_at: new Date().toISOString(),
      };
      if (!record && !current) return undefined;
      const details = {
        stopped_by: "grade-run" as const,
        graded_documents: summary.graded,
        remaining_documents: [...summary.remaining],
      };
      if (record) return finishStopRequest(executionPath, request, details);
      // Without a record the request is still removed: the run it was meant for has exited.
      rmSync(stopRequestPath(executionPath, request.target), { force: true });
      return undefined;
    },
    unregister: removeMarker,
  };
}
