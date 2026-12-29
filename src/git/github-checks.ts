import { spawnSync } from "node:child_process";
import { redactSensitiveText, stripTerminalControlSequences } from "../shared/text.js";

export type CheckWaitOptions = {
  checksTimeout?: string;
  checksStartTimeout?: string;
  checksInterval?: string;
};

type Timing = { timeout: number; startTimeout: number; interval: number };
type Row = {
  key: string;
  name: string;
  state: string;
  done: boolean;
  failed: boolean;
  details?: string;
};
type RecordValue = Record<string, unknown>;

/**
 * Exit codes of the wait itself. 1 and 128 or more stay for what comes before it: invalid
 * arguments, a refused range, and the exit code of a failed `git push`.
 */
export const CHECKS_FAILED = 7;
export const CHECKS_UNKNOWN = 8;

class CheckError extends Error {
  constructor(
    readonly code: number,
    message: string,
  ) {
    super(message);
  }
}

/** A failed request can be retried, but never indefinitely. */
class RequestFailure extends CheckError {}

class RequestTimeout extends RequestFailure {
  constructor() {
    super(CHECKS_UNKNOWN, "checks: a gh request timed out");
  }
}

const UNIT_SECONDS: Readonly<Record<string, number>> = { s: 1, m: 60, h: 3600, d: 86400 };

export function checkWaitTiming(options: CheckWaitOptions): Timing {
  const seconds = (value: string | undefined, fallback: number): number => {
    if (value === undefined) return fallback * 1000;
    const match = /^([1-9][0-9]*)([smhd]?)$/u.exec(value);
    if (!match) {
      throw new Error(
        "Check wait durations must be <positive integer><s|m|h|d> (e.g. 30m) or positive integer seconds",
      );
    }
    const result = Number(match[1]) * (UNIT_SECONDS[match[2]!] ?? 1);
    if (!Number.isSafeInteger(result) || result > 86400) {
      throw new Error("Check wait durations must be at most 86400 seconds (1d)");
    }
    return result * 1000;
  };
  return {
    timeout: seconds(options.checksTimeout, 1800),
    startTimeout: seconds(options.checksStartTimeout, 60),
    interval: seconds(options.checksInterval, 5),
  };
}

/** The push URL, rather than the fetch URL or gh's default repo, selects the GitHub host/repo. */
export function githubRepository(endpoint: string): { host: string; repo: string } {
  const scp = /^(?:[^/@:]+@)?([^/:]+):([^/].*)$/u.exec(endpoint);
  let host: string;
  let path: string;
  try {
    const url = new URL(scp && !endpoint.includes("://") ? `ssh://${scp[1]}/${scp[2]}` : endpoint);
    if (!["https:", "ssh:"].includes(url.protocol)) throw new Error();
    if (url.search || url.hash || url.port) throw new Error();
    host = url.hostname;
    path = url.pathname.replace(/^\//u, "").replace(/\.git$/u, "");
  } catch {
    throw new CheckError(
      CHECKS_UNKNOWN,
      "checks: unsupported push URL; use a GitHub HTTPS/SSH remote",
    );
  }
  if (!/^[a-zA-Z0-9.-]+$/u.test(host) || !/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/u.test(path)) {
    throw new CheckError(
      CHECKS_UNKNOWN,
      "checks: unsupported push URL; use a GitHub HTTPS/SSH remote",
    );
  }
  return { host, repo: path };
}

function record(value: unknown): RecordValue {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new CheckError(
      CHECKS_UNKNOWN,
      "checks: malformed GitHub response; update gh and retry wait-checks",
    );
  }
  return value as RecordValue;
}

function list(value: unknown): RecordValue[] {
  if (!Array.isArray(value)) {
    throw new CheckError(
      CHECKS_UNKNOWN,
      "checks: malformed GitHub response; update gh and retry wait-checks",
    );
  }
  return value.map(record);
}

function text(value: unknown): string {
  if (typeof value !== "string") {
    throw new CheckError(
      CHECKS_UNKNOWN,
      "checks: malformed GitHub response; update gh and retry wait-checks",
    );
  }
  return value;
}

function id(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0) {
    throw new CheckError(
      CHECKS_UNKNOWN,
      "checks: malformed GitHub response; update gh and retry wait-checks",
    );
  }
  return value;
}

const PASSED = new Set(["success", "neutral", "skipped"]);
const MAX_CONSECUTIVE_REQUEST_FAILURES = 3;

/** Keep all branches, and supersede cancellations only within a workflow on the same branch. */
function supersededCancellations(runs: RecordValue[]): Set<RecordValue> {
  const group = (run: RecordValue): string | undefined =>
    typeof run.workflow_id === "number" &&
    Number.isSafeInteger(run.workflow_id) &&
    run.workflow_id > 0 &&
    typeof run.head_branch === "string" &&
    run.head_branch.length > 0 &&
    typeof run.run_number === "number" &&
    Number.isSafeInteger(run.run_number) &&
    run.run_number > 0
      ? JSON.stringify([run.workflow_id, run.head_branch])
      : undefined;
  const latest = new Map<string, RecordValue>();
  for (const run of runs) {
    const key = group(run);
    if (key === undefined) continue;
    const previous = latest.get(key);
    if (!previous || (run.run_number as number) > (previous.run_number as number))
      latest.set(key, run);
  }
  return new Set(
    runs.filter((run) => {
      const key = group(run);
      const newer = key === undefined ? undefined : latest.get(key);
      return (
        run.status === "completed" &&
        run.conclusion === "cancelled" &&
        newer !== undefined &&
        (newer.run_number as number) > (run.run_number as number) &&
        newer.status === "completed" &&
        newer.conclusion === "success"
      );
    }),
  );
}

function safeCheckText(raw: string): string {
  return redactSensitiveText(
    stripTerminalControlSequences(raw).replace(
      /(\b(?:Proxy-)?Authorization\s*[:=]\s*Basic\s+)[A-Za-z0-9+/]+=*/giu,
      "$1[REDACTED]",
    ),
  );
}

function checkRow(key: string, name: string, status: unknown, conclusion: unknown): Row {
  const state = text(status);
  const done = state === "completed";
  // A missing/unknown conclusion on a completed check must never become success.
  const result = done ? text(conclusion) : state;
  return { key, name, state: result, done, failed: done && !PASSED.has(result) };
}

/** Redact before selecting lines or truncating, including masks declared in Actions logs. */
export function checkLogExcerpt(raw: string): string {
  let cleaned = stripTerminalControlSequences(raw);
  for (const match of cleaned.matchAll(/::add-mask::([^\r\n]+)/gu)) {
    const mask = match[1]!.replace(/%0A/giu, "\n").replace(/%0D/giu, "\r").replace(/%25/giu, "%");
    if (mask) cleaned = cleaned.split(mask).join("[REDACTED]");
  }
  cleaned = cleaned.replace(/::add-mask::[^\r\n]*/gu, "::add-mask::[REDACTED]");
  return safeCheckText(cleaned).split(/\r?\n/u).filter(Boolean).slice(-40).join("\n").slice(-8000);
}

/** Read only: all Actions runs, check runs and latest commit statuses for the pinned commit. */
export async function waitForGithubChecks(
  target: { root: string; endpoint: string; commit: string },
  options: CheckWaitOptions,
): Promise<number> {
  const timing = checkWaitTiming(options);
  const started = Date.now();
  const deadline = started + timing.timeout;
  const out = (message: string): void => {
    process.stdout.write(`${safeCheckText(message)}\n`);
  };
  const err = (message: string): void => {
    process.stderr.write(`${safeCheckText(message)}\n`);
  };
  let rows: Row[] = [];
  try {
    const { host, repo } = githubRepository(target.endpoint);
    const gh = (args: string[]): string => {
      const remaining = deadline - Date.now();
      if (remaining <= 0)
        throw new CheckError(2, "checks: timeout; retry wait-checks for the same commit");
      const result = spawnSync("gh", args, {
        cwd: target.root,
        env: { ...process.env, GH_PROMPT_DISABLED: "1", GH_PAGER: "cat", NO_COLOR: "1" },
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
        timeout: Math.min(30000, remaining),
        killSignal: "SIGKILL",
        maxBuffer: 16 * 1024 * 1024,
      });
      // Never print subprocess stderr, arguments or spawn errors: they can contain credentials.
      const errorCode = result.error && "code" in result.error ? result.error.code : undefined;
      if (errorCode === "ENOENT") {
        throw new CheckError(4, "checks: gh_missing; install GitHub CLI, then retry wait-checks");
      }
      if (errorCode === "ETIMEDOUT") {
        throw new RequestTimeout();
      }
      if (result.status === 4 || (args[0] === "auth" && result.status !== 0 && !result.error)) {
        throw new CheckError(
          5,
          `checks: not_authenticated; run gh auth login --hostname ${host}, then retry wait-checks`,
        );
      }
      if (
        result.status !== 0 &&
        /(?:unknown|unrecognized) (?:shorthand )?(?:flag|option|argument)|(?:invalid|requires? an?|accepts?) .*argument/iu.test(
          result.stderr,
        )
      ) {
        throw new CheckError(
          CHECKS_UNKNOWN,
          "checks: gh_unsupported_argument; update GitHub CLI (2.46.0 or newer), then retry wait-checks",
        );
      }
      if (result.error || result.status !== 0) {
        throw new RequestFailure(
          CHECKS_UNKNOWN,
          "checks: gh request failed; check network, repository access and gh version, then retry wait-checks",
        );
      }
      return result.stdout;
    };
    const api = (path: string, field?: string): RecordValue[] => {
      const entries: RecordValue[] = [];
      let total = 0;
      for (let page = 1; ; page++) {
        const raw = gh([
          "api",
          "--hostname",
          host,
          "--method",
          "GET",
          `repos/${repo}/${path}&page=${page}`,
        ]);
        let items: RecordValue[];
        try {
          const value: unknown = JSON.parse(raw);
          const object = field ? record(value) : undefined;
          items = list(field ? object![field] : value);
          if (object && typeof object.total_count === "number")
            total = Math.max(total, object.total_count);
        } catch {
          throw new CheckError(
            CHECKS_UNKNOWN,
            "checks: malformed GitHub response; update gh and retry wait-checks",
          );
        }
        entries.push(...items);
        if (items.length < 100) break;
      }
      if (total > entries.length)
        throw new CheckError(
          CHECKS_UNKNOWN,
          "checks: malformed GitHub response; incomplete pagination; retry wait-checks",
        );
      return entries;
    };
    out(`Checks commit: ${target.commit} (${host}/${repo})`);
    const seen = new Map<string, string>();
    const reportedLogs = new Set<string>();
    let settled: string | undefined;
    let everSeen = false;
    let authenticated = false;
    /** One round of requests. Returns the exit code once every check has finished. */
    const poll = (): number | undefined => {
      if (!authenticated) gh(["auth", "status", "--hostname", host]);
      authenticated = true;
      const runs = api(`actions/runs?head_sha=${target.commit}&per_page=100`, "workflow_runs");
      const checks = api(
        `commits/${target.commit}/check-runs?filter=latest&per_page=100`,
        "check_runs",
      );
      const statuses = api(`commits/${target.commit}/statuses?per_page=100`);
      const superseded = supersededCancellations(runs);
      const supersededSuites = new Set(
        [...superseded]
          .map((run) => run.check_suite_id)
          .filter(
            (value): value is number =>
              typeof value === "number" && Number.isSafeInteger(value) && value > 0,
          ),
      );
      rows = runs.map((run) => {
        if (run.head_sha !== target.commit)
          throw new CheckError(
            CHECKS_UNKNOWN,
            "checks: unexpected commit in GitHub response; retry wait-checks",
          );
        const row = checkRow(
          `run:${id(run.id)}:${id(run.run_attempt)}`,
          `workflow ${text(run.name)}`,
          run.status,
          run.conclusion,
        );
        if (superseded.has(run)) {
          row.failed = false;
          row.state = "cancelled (superseded by successful run)";
        }
        return row;
      });
      rows.push(
        ...checks.map((check) => {
          if (check.head_sha !== target.commit)
            throw new CheckError(
              CHECKS_UNKNOWN,
              "checks: unexpected commit in GitHub response; retry wait-checks",
            );
          const row = checkRow(
            `check:${id(check.id)}`,
            text(check.name),
            check.status,
            check.conclusion,
          );
          if (
            row.state === "cancelled" &&
            check.check_suite !== null &&
            typeof check.check_suite === "object" &&
            supersededSuites.has(record(check.check_suite).id as number)
          ) {
            row.failed = false;
            row.state = "cancelled (superseded by successful run)";
          }
          if (row.failed && check.output !== null && check.output !== undefined) {
            const output = record(check.output);
            row.details = checkLogExcerpt(
              [output.title, output.summary, output.text]
                .filter((value): value is string => typeof value === "string")
                .join("\n"),
            );
          }
          return row;
        }),
      );
      const contexts = new Set<string>();
      for (const status of statuses) {
        const name = text(status.context);
        const context = name.toLowerCase();
        if (contexts.has(context)) continue; // Contexts are case insensitive; newest first.
        contexts.add(context);
        const state = text(status.state);
        rows.push({
          key: `status:${context}`,
          name,
          state,
          done: state !== "pending",
          failed: !["success", "pending"].includes(state),
          ...(typeof status.description === "string"
            ? { details: checkLogExcerpt(status.description) }
            : {}),
        });
      }
      for (const row of rows) {
        if (seen.get(row.key) !== row.state) {
          out(
            `${row.failed ? "FAILED" : row.done ? "DONE" : "WAIT"} ${row.name}: ${row.state} (${row.key})`,
          );
          seen.set(row.key, row.state);
          if (row.failed && row.details) out(row.details);
        }
      }
      for (const run of runs) {
        const key = `run:${id(run.id)}:${id(run.run_attempt)}`;
        if (
          run.status !== "completed" ||
          PASSED.has(text(run.conclusion)) ||
          superseded.has(run) ||
          reportedLogs.has(key)
        )
          continue;
        reportedLogs.add(key);
        out(
          `Failed run: https://${host}/${repo}/actions/runs/${id(run.id)}/attempts/${id(run.run_attempt)}`,
        );
        // Keep diagnostics available even when GitHub has expired or not yet prepared the logs.
        try {
          const jobs = api(
            `actions/runs/${id(run.id)}/attempts/${id(run.run_attempt)}/jobs?per_page=100`,
            "jobs",
          );
          let failedJobs = 0;
          for (const job of jobs) {
            if (job.status !== "completed" || PASSED.has(text(job.conclusion))) continue;
            failedJobs++;
            const steps = list(job.steps).filter(
              (step) =>
                step.conclusion !== null &&
                step.conclusion !== undefined &&
                !PASSED.has(text(step.conclusion)),
            );
            out(
              `Failed job: ${text(job.name)}; steps: ${steps.map((step) => text(step.name)).join(", ") || "unavailable"}`,
            );
            try {
              const log = gh([
                "run",
                "view",
                String(id(run.id)),
                "--repo",
                `${host}/${repo}`,
                "--attempt",
                String(id(run.run_attempt)),
                "--job",
                String(id(job.id)),
                "--log-failed",
              ]);
              out(checkLogExcerpt(log) || "Failed log unavailable; inspect the run on GitHub");
            } catch (error) {
              // The failure is already known: missing diagnostics must not change the exit code.
              if (error instanceof CheckError) err(error.message);
              err("Failed log unavailable; inspect the run on GitHub (logs may have expired)");
            }
          }
          if (failedJobs === 0)
            err("Failed job/step details unavailable; inspect the run on GitHub");
        } catch (error) {
          if (error instanceof CheckError) err(error.message);
          err("Failed job details unavailable; inspect the run on GitHub");
        }
      }
      everSeen ||= rows.length > 0;
      const signature = rows
        .map((row) => `${row.key}:${row.state}`)
        .sort()
        .join("|");
      const complete = rows.length > 0 && rows.every((row) => row.done);
      // A second complete snapshot discovers delayed sibling workflows/checks before returning.
      if (complete && settled === signature) {
        out("Checks summary:");
        for (const row of rows) out(`  ${row.name}: ${row.state} (${row.key})`);
        return rows.some((row) => row.failed) ? CHECKS_FAILED : 0;
      }
      settled = complete ? signature : undefined;
      if (!everSeen && Date.now() - started >= Math.min(timing.startTimeout, timing.timeout)) {
        const workflows = api("actions/workflows?per_page=100", "workflows");
        const enabled = workflows.some((workflow) => workflow.state === "active");
        throw new CheckError(
          enabled ? 6 : 3,
          enabled
            ? "checks: not_started; check workflow triggers, branch/path filters and Actions permissions, then retry wait-checks"
            : "checks: no_checks; no checks or active workflows found; configure CI or confirm that this commit needs no checks",
        );
      }
      if (rows.length === 0) out("Checks not started; waiting for registration");
      return undefined;
    };
    let consecutiveFailures = 0;
    for (;;) {
      try {
        const code = poll();
        consecutiveFailures = 0;
        if (code !== undefined) return code;
      } catch (error) {
        if (!(error instanceof RequestFailure)) throw error;
        settled = undefined;
        consecutiveFailures++;
        if (Date.now() >= deadline)
          throw new CheckError(2, "checks: timeout; retry wait-checks for the same commit");
        if (consecutiveFailures >= MAX_CONSECUTIVE_REQUEST_FAILURES)
          throw new CheckError(
            CHECKS_UNKNOWN,
            `checks: ${consecutiveFailures} consecutive gh polling rounds failed; check network, repository access and gh version, then retry wait-checks`,
          );
        err(error.message);
      }
      if (Date.now() >= deadline)
        throw new CheckError(2, "checks: timeout; retry wait-checks for the same commit");
      await new Promise((resolve) =>
        setTimeout(resolve, Math.min(timing.interval, Math.max(1, deadline - Date.now()))),
      );
    }
  } catch (error) {
    for (const row of rows) out(`  ${row.name}: ${row.state} (${row.key})`);
    err(
      error instanceof CheckError
        ? error.message
        : "checks: unexpected response; update gh and retry wait-checks",
    );
    // A failure in the latest list decides the result even if the wait could not finish.
    if (rows.some((row) => row.failed)) return CHECKS_FAILED;
    return error instanceof CheckError ? error.code : CHECKS_UNKNOWN;
  }
}
