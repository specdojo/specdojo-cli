import * as childProcess from "node:child_process";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CHECKS_FAILED,
  CHECKS_UNKNOWN,
  checkLogExcerpt,
  checkWaitTiming,
  githubRepository,
  waitForGithubChecks,
} from "../../../src/git/github-checks.js";

vi.mock("node:child_process", async (original) => ({ ...(await original<typeof childProcess>()) }));

const commit = "a".repeat(40);
const target = { root: ".", endpoint: "https://github.com/owner/repo.git", commit };
const timing = { checksTimeout: "10", checksStartTimeout: "2", checksInterval: "1" };
const run = (state = "completed", conclusion: string | null = "success", number = 1) => ({
  id: number,
  run_attempt: 1,
  name: `CI ${number}`,
  status: state,
  conclusion,
  head_sha: commit,
  workflow_id: 100,
  head_branch: "develop",
  run_number: number,
  check_suite_id: number + 1000,
});
const check = (state = "completed", conclusion: string | null = "success") => ({
  id: 10,
  name: "Windows",
  status: state,
  conclusion,
  head_sha: commit,
});
let stdout: ReturnType<typeof vi.spyOn>;
let stderr: ReturnType<typeof vi.spyOn>;
let polls: number;

type Reply = { status?: number; error?: NodeJS.ErrnoException; output?: string; stderr?: string };
function mockGh(reply: (args: string[], poll: number) => Reply | undefined = () => undefined) {
  return vi.spyOn(childProcess, "spawnSync").mockImplementation((_command, input) => {
    const args = input as string[];
    if (args.some((arg) => arg.includes("actions/runs?") && arg.includes("&page=1"))) polls++;
    const allowedFlags = new Set([
      "--hostname",
      "--method",
      "--repo",
      "--attempt",
      "--job",
      "--log-failed",
    ]);
    if (args.some((arg) => arg.startsWith("--") && !allowedFlags.has(arg))) {
      return { status: 1, stderr: "unknown flag: --slurp", stdout: "" } as ReturnType<
        typeof childProcess.spawnSync
      >;
    }
    const custom = reply(args, polls);
    const path = args.at(-1) ?? "";
    const output =
      custom?.output ??
      (args[0] === "auth"
        ? ""
        : JSON.stringify(
            path.includes("actions/runs?")
              ? { workflow_runs: [run()] }
              : path.includes("check-runs?")
                ? { check_runs: [] }
                : path.includes("actions/workflows?")
                  ? { workflows: [{ state: "active" }] }
                  : [],
          ));
    return {
      pid: 1,
      status: custom?.status ?? 0,
      signal: null,
      stdout: output,
      stderr: custom?.stderr ?? "never print subprocess stderr",
      output: [],
      error: custom?.error,
    } as ReturnType<typeof childProcess.spawnSync>;
  });
}

function shown(): string {
  return stdout.mock.calls.map(([value]: unknown[]) => String(value)).join("");
}
function errors(): string {
  return stderr.mock.calls.map(([value]: unknown[]) => String(value)).join("");
}

beforeEach(() => {
  vi.useFakeTimers();
  polls = 0;
  stdout = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
  stderr = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("GitHub check monitoring", () => {
  it("pins every request to the push host and SHA and waits for a stable complete list", async () => {
    const gh = mockGh((args, poll) =>
      args.at(-1)?.includes("actions/runs?")
        ? {
            output: JSON.stringify({
              workflow_runs:
                poll === 1
                  ? [run()]
                  : [
                      run(),
                      run(poll === 2 ? "queued" : "completed", poll === 2 ? null : "success", 2),
                    ],
            }),
          }
        : undefined,
    );
    const result = waitForGithubChecks(target, timing);
    await vi.advanceTimersByTimeAsync(3000);
    expect(await result).toBe(0);
    expect(polls).toBe(4);
    expect(shown()).toContain("CI 2: queued");
    expect(shown()).toContain("Checks summary:");
    expect(gh.mock.calls.every(([command]) => command === "gh")).toBe(true);
    const calls = gh.mock.calls.map(([, args]) => args as string[]);
    expect(
      calls
        .filter((args) => args[0] === "api")
        .every(
          (args) =>
            args.includes("GET") && !args.includes("--slurp") && args.at(-1)?.includes("&page=1"),
        ),
    ).toBe(true);
    expect(
      calls.some((args) =>
        args.includes(`repos/owner/repo/actions/runs?head_sha=${commit}&per_page=100&page=1`),
      ),
    ).toBe(true);
  });

  it("reports failures immediately, waits for siblings and prints job/step names and redacted log excerpts", async () => {
    const secret = ["ghp", "x".repeat(30)].join("_");
    mockGh((args, poll) => {
      const path = args.at(-1) ?? "";
      if (path.includes("actions/runs?"))
        return {
          output: JSON.stringify({
            workflow_runs: [
              run("completed", "failure"),
              run(poll < 3 ? "in_progress" : "completed", poll < 3 ? null : "success", 2),
            ],
          }),
        };
      if (path.includes("check-runs?"))
        return { output: JSON.stringify({ check_runs: [check("completed", "failure")] }) };
      if (path.includes("/jobs?"))
        return {
          output: JSON.stringify({
            jobs: [
              {
                id: 50,
                name: "Windows build",
                status: "completed",
                conclusion: "failure",
                steps: [
                  { name: "Compile", conclusion: "failure" },
                  { name: "Setup", conclusion: "success" },
                ],
              },
            ],
          }),
        };
      if (args[0] === "run")
        return { output: `compile failed\npassword=private-value\n${secret}\n` };
      return undefined;
    });
    const result = waitForGithubChecks(target, timing);
    expect(shown()).toContain("FAILED Windows: failure");
    expect(shown()).toContain("Failed job: Windows build; steps: Compile");
    expect(shown()).not.toContain(secret);
    expect(shown()).not.toContain("private-value");
    expect(shown()).toContain("compile failed");
    await vi.advanceTimersByTimeAsync(3000);
    expect(await result).toBe(CHECKS_FAILED);
    expect(polls).toBe(4);
  });

  it("reads multiple pages of checks and statuses", async () => {
    mockGh((args) => {
      const path = args.at(-1) ?? "";
      const second = path.includes("&page=2");
      if (path.includes("check-runs?"))
        return {
          output: JSON.stringify({
            total_count: 101,
            check_runs: second
              ? [{ ...check(), id: 111 }]
              : Array.from({ length: 100 }, (_, i) => ({ ...check(), id: i + 1 })),
          }),
        };
      if (path.includes("/statuses?"))
        return {
          output: JSON.stringify(
            second
              ? [{ context: "last", state: "success" }]
              : Array.from({ length: 100 }, (_, i) => ({
                  context: `external${i}`,
                  state: "success",
                })),
          ),
        };
      return undefined;
    });
    const result = waitForGithubChecks(target, timing);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await result).toBe(0);
    expect(shown()).toContain("last: success");
    expect(shown()).toContain("check:111");
  });

  it("uses the newest status for case-insensitive matching contexts", async () => {
    mockGh((args) =>
      args.at(-1)?.includes("/statuses?")
        ? {
            output: JSON.stringify([
              { context: "external", state: "success" },
              { context: "EXTERNAL", state: "failure" },
            ]),
          }
        : undefined,
    );
    const result = waitForGithubChecks(target, timing);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await result).toBe(0);
    expect(shown()).toContain("external: success");
    expect(shown()).not.toContain("EXTERNAL: failure");
  });

  it.each(["unknown flag", "unknown shorthand flag", "invalid argument"])(
    "identifies %s without retrying or revealing stderr",
    async (message) => {
      mockGh((args) =>
        args[0] === "api" ? { status: 1, stderr: `${message}: --private-secret` } : undefined,
      );
      expect(await waitForGithubChecks(target, timing)).toBe(CHECKS_UNKNOWN);
      expect(polls).toBe(1);
      expect(errors()).toContain("gh_unsupported_argument");
      expect(errors()).not.toContain("private-secret");
    },
  );

  it("recovers from request failures, resets the counter after a full poll and requires two fresh snapshots", async () => {
    mockGh((args, poll) =>
      args.at(-1)?.includes("/statuses?") && [1, 2, 4, 5].includes(poll)
        ? { status: 1, stderr: "HTTP 502: hidden" }
        : undefined,
    );
    const result = waitForGithubChecks(target, timing);
    await vi.advanceTimersByTimeAsync(6000);
    expect(await result).toBe(0);
    expect(polls).toBe(7);
    expect(errors()).not.toContain("hidden");
  });

  it("stops after three consecutive failed polls even when earlier requests in each poll succeed", async () => {
    mockGh((args) => (args.at(-1)?.includes("/statuses?") ? { status: 1 } : undefined));
    const result = waitForGithubChecks(target, timing);
    await vi.advanceTimersByTimeAsync(2000);
    expect(await result).toBe(CHECKS_UNKNOWN);
    expect(polls).toBe(3);
    expect(errors()).toContain("3 consecutive gh polling rounds failed");
  });

  it.each([
    { status: 1, stderr: "HTTP 502: hidden" },
    { error: Object.assign(new Error("hidden"), { code: "ECONNRESET" }) },
    { error: Object.assign(new Error("hidden"), { code: "ETIMEDOUT" }) },
  ])("recovers from a single failed API request (%o)", async (reply) => {
    mockGh((args, poll) =>
      args.at(-1)?.includes("actions/runs?") && poll === 1 ? reply : undefined,
    );
    const result = waitForGithubChecks(target, timing);
    await vi.advanceTimersByTimeAsync(2000);
    expect(await result).toBe(0);
    expect(polls).toBe(3);
    expect(errors()).not.toContain("hidden");
  });

  it("bounds consecutive request timeouts as well as nonzero gh exits", async () => {
    mockGh((args) =>
      args[0] === "api"
        ? {
            error: Object.assign(new Error("hidden"), { code: "ETIMEDOUT" }),
          }
        : undefined,
    );
    const result = waitForGithubChecks(target, timing);
    await vi.advanceTimersByTimeAsync(2000);
    expect(await result).toBe(CHECKS_UNKNOWN);
    expect(polls).toBe(3);
  });

  it("retries a failed later page without accepting a partial run list", async () => {
    mockGh((args, poll) => {
      const path = args.at(-1) ?? "";
      if (!path.includes("actions/runs?")) return undefined;
      if (path.includes("page=2"))
        return poll === 1
          ? { status: 1 }
          : {
              output: JSON.stringify({ workflow_runs: [run("completed", "failure", 101)] }),
            };
      return {
        output: JSON.stringify({
          workflow_runs: Array.from({ length: 100 }, (_, i) => run("completed", "success", i + 1)),
        }),
      };
    });
    const result = waitForGithubChecks(target, timing);
    await vi.advanceTimersByTimeAsync(2000);
    expect(await result).toBe(CHECKS_FAILED);
    expect(polls).toBe(3);
  });

  it("does not retry an authentication error during API polling", async () => {
    mockGh((args) => (args[0] === "api" ? { status: 4 } : undefined));
    expect(await waitForGithubChecks(target, timing)).toBe(5);
    expect(polls).toBe(1);
  });

  it("keeps a known failure when later snapshot requests repeatedly fail", async () => {
    mockGh((args, poll) =>
      args.at(-1)?.includes("actions/runs?")
        ? poll > 1
          ? { status: 1 }
          : {
              output: JSON.stringify({ workflow_runs: [run("completed", "failure")] }),
            }
        : undefined,
    );
    const result = waitForGithubChecks(target, timing);
    await vi.advanceTimersByTimeAsync(3000);
    expect(await result).toBe(CHECKS_FAILED);
    expect(polls).toBe(4);
  });

  it.each([
    ["a newer successful run", [run("completed", "cancelled"), run("completed", "success", 2)], 0],
    ["no replacement", [run("completed", "cancelled")], 7],
    ["an older success", [run(), run("completed", "cancelled", 2)], 7],
    [
      "a different workflow",
      [run("completed", "cancelled"), { ...run("completed", "success", 2), workflow_id: 200 }],
      7,
    ],
    [
      "a different branch",
      [run("completed", "cancelled"), { ...run("completed", "success", 2), head_branch: "other" }],
      7,
    ],
    [
      "unknown branch",
      [{ ...run("completed", "cancelled"), head_branch: null }, run("completed", "success", 2)],
      7,
    ],
    [
      "missing workflow identity",
      [
        { ...run("completed", "cancelled"), workflow_id: undefined },
        run("completed", "success", 2),
      ],
      7,
    ],
    ["a skipped replacement", [run("completed", "cancelled"), run("completed", "skipped", 2)], 7],
    [
      "a newer failure after success",
      [
        run("completed", "cancelled"),
        run("completed", "success", 2),
        run("completed", "failure", 3),
      ],
      7,
    ],
    [
      "runner acquisition failure",
      [run("completed", "failure"), run("completed", "success", 2)],
      7,
    ],
  ] as const)("handles cancellation with %s conservatively", async (_, runs, expected) => {
    mockGh((args) =>
      args.at(-1)?.includes("actions/runs?")
        ? { output: JSON.stringify({ workflow_runs: [...runs].reverse() }) }
        : undefined,
    );
    const result = waitForGithubChecks(target, timing);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await result).toBe(expected);
    if (expected === 0) {
      expect(shown()).toContain("superseded by successful run");
      expect(shown()).not.toContain("Failed run:");
    }
  });

  it("waits for the newer run to pass before superseding cancellation", async () => {
    mockGh((args, poll) =>
      args.at(-1)?.includes("actions/runs?")
        ? {
            output: JSON.stringify({
              workflow_runs: [
                run("completed", "cancelled"),
                run(poll < 3 ? "in_progress" : "completed", poll < 3 ? null : "success", 2),
              ],
            }),
          }
        : undefined,
    );
    const result = waitForGithubChecks(target, timing);
    await vi.advanceTimersByTimeAsync(3000);
    expect(await result).toBe(0);
    expect(polls).toBe(4);
  });

  it.each([
    [1001, "cancelled", 0],
    [1002, "cancelled", 7],
    [undefined, "cancelled", 7],
    [1001, "failure", 7],
  ] as const)(
    "only supersedes cancelled check runs linked to the replaced suite (%s, %s)",
    async (suite, conclusion, expected) => {
      mockGh((args) => {
        const path = args.at(-1) ?? "";
        if (path.includes("actions/runs?"))
          return {
            output: JSON.stringify({
              workflow_runs: [run("completed", "cancelled"), run("completed", "success", 2)],
            }),
          };
        if (path.includes("check-runs?"))
          return {
            output: JSON.stringify({
              check_runs: [
                {
                  ...check("completed", conclusion),
                  check_suite: suite === undefined ? undefined : { id: suite },
                },
              ],
            }),
          };
        return undefined;
      });
      const result = waitForGithubChecks(target, timing);
      await vi.advanceTimersByTimeAsync(1000);
      expect(await result).toBe(expected);
    },
  );

  it("waits for delayed registration and distinguishes no checks from workflows that never start", async () => {
    let active = false;
    mockGh((args) => {
      const path = args.at(-1) ?? "";
      if (path.includes("actions/runs?")) return { output: '{"workflow_runs":[]}' };
      if (path.includes("actions/workflows?"))
        return { output: JSON.stringify({ workflows: active ? [{ state: "active" }] : [] }) };
      return undefined;
    });
    let result = waitForGithubChecks(target, timing);
    await vi.advanceTimersByTimeAsync(2000);
    expect(await result).toBe(3);
    expect(errors()).toContain("no_checks");
    active = true;
    result = waitForGithubChecks(target, timing);
    await vi.advanceTimersByTimeAsync(2000);
    expect(await result).toBe(6);
    expect(errors()).toContain("not_started");
    expect(shown()).toContain("Checks not started");
  });

  it("discovers a check that starts after an empty response", async () => {
    mockGh((args, poll) =>
      args.at(-1)?.includes("actions/runs?") && poll === 1
        ? { output: '{"workflow_runs":[]}' }
        : undefined,
    );
    const result = waitForGithubChecks(target, timing);
    await vi.advanceTimersByTimeAsync(2000);
    expect(await result).toBe(0);
    expect(polls).toBe(3);
  });

  it("reports external failure summaries and refuses truncated API search results", async () => {
    mockGh((args) => {
      const path = args.at(-1) ?? "";
      if (path.includes("check-runs?"))
        return {
          output: JSON.stringify({
            check_runs: [
              {
                ...check("completed", "failure"),
                output: {
                  title: "external validation",
                  summary: "Compilation failed",
                  text: "password=opaque-value",
                },
              },
            ],
          }),
        };
      if (path.includes("/statuses?"))
        return {
          output: JSON.stringify([
            { context: "vendor", state: "error", description: "Vendor timeout" },
          ]),
        };
      return undefined;
    });
    const result = waitForGithubChecks(target, timing);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await result).toBe(CHECKS_FAILED);
    expect(shown()).toContain("Compilation failed");
    expect(shown()).toContain("Vendor timeout");
    expect(shown()).not.toContain("opaque-value");
    mockGh((args) =>
      args.at(-1)?.includes("actions/runs?")
        ? { output: JSON.stringify({ total_count: 1001, workflow_runs: [run()] }) }
        : undefined,
    );
    expect(await waitForGithubChecks(target, timing)).toBe(CHECKS_UNKNOWN);
    expect(errors()).toContain("malformed");
  });

  it.each(["queued", "in_progress", "waiting", "requested", "pending"])(
    "times out instead of passing %s",
    async (state) => {
      mockGh((args) =>
        args.at(-1)?.includes("actions/runs?")
          ? { output: JSON.stringify({ workflow_runs: [run(state, null)] }) }
          : undefined,
      );
      const result = waitForGithubChecks(target, { ...timing, checksTimeout: "2" });
      await vi.advanceTimersByTimeAsync(2000);
      expect(await result).toBe(2);
      expect(errors()).toContain("timeout");
      expect(shown()).toContain(state);
    },
  );

  it.each(["cancelled", "timed_out", "action_required", "stale", "startup_failure", "unknown"])(
    "does not pass a completed %s result",
    async (conclusion) => {
      mockGh((args) =>
        args.at(-1)?.includes("check-runs?")
          ? { output: JSON.stringify({ check_runs: [check("completed", conclusion)] }) }
          : undefined,
      );
      const result = waitForGithubChecks(target, timing);
      await vi.advanceTimersByTimeAsync(1000);
      expect(await result).toBe(CHECKS_FAILED);
    },
  );

  it.each([
    [{ error: Object.assign(new Error("hidden"), { code: "ENOENT" }) }, 4, "gh_missing"],
    [{ status: 1 }, 5, "not_authenticated"],
    [{ status: 4 }, 5, "not_authenticated"],
  ] as const)("classifies gh launch/authentication failures", async (reply, code, message) => {
    mockGh(() => reply);
    expect(await waitForGithubChecks(target, timing)).toBe(code);
    expect(polls).toBe(0);
    expect(errors()).toContain(message);
    expect(errors()).not.toContain("hidden");
    expect(errors()).not.toContain("never print");
  });

  it.each(["not JSON", "{}", "[]", '{"workflow_runs":{}}', '{"workflow_runs":[{}]}'])(
    "fails closed on malformed output %s",
    async (output) => {
      mockGh((args) => (args[0] === "api" ? { output } : undefined));
      expect(await waitForGithubChecks(target, timing)).toBe(CHECKS_UNKNOWN);
      expect(errors()).toContain("malformed");
    },
  );

  it("keeps waiting after single requests time out, and stops at the overall deadline", async () => {
    const timedOut = { error: Object.assign(new Error("hidden"), { code: "ETIMEDOUT" }) };
    let authCalls = 0;
    mockGh((args, poll) => {
      if (args[0] === "auth" && ++authCalls === 1) return timedOut;
      return args.at(-1)?.includes("check-runs?") && poll === 2 ? timedOut : undefined;
    });
    let result = waitForGithubChecks(target, timing);
    await vi.advanceTimersByTimeAsync(4000);
    expect(await result).toBe(0);
    expect(polls).toBe(4);
    expect(errors()).toContain("a gh request timed out");

    mockGh(() => timedOut);
    result = waitForGithubChecks(target, { ...timing, checksTimeout: "2" });
    await vi.advanceTimersByTimeAsync(2000);
    expect(await result).toBe(2);
    expect(errors()).toContain("checks: timeout");
    expect(errors()).not.toContain("hidden");
  });

  it.each([
    ["a timeout", { error: Object.assign(new Error("hidden"), { code: "ETIMEDOUT" }) }],
    ["an authentication error", { status: 4 }],
    ["an unsupported argument", { status: 1, stderr: "unknown flag: --log-failed" }],
  ])("reports failed checks when the failed log ends in %s", async (_, reply) => {
    mockGh((args) => {
      const path = args.at(-1) ?? "";
      if (path.includes("actions/runs?"))
        return { output: JSON.stringify({ workflow_runs: [run("completed", "failure")] }) };
      if (path.includes("/jobs?"))
        return {
          output: JSON.stringify({
            jobs: [
              { id: 50, name: "Build", status: "completed", conclusion: "failure", steps: [] },
            ],
          }),
        };
      return args[0] === "run" ? reply : undefined;
    });
    const result = waitForGithubChecks(target, timing);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await result).toBe(CHECKS_FAILED);
    expect(errors()).toContain("Failed log unavailable");
  });

  it("reports a known failure when the other checks do not finish in time", async () => {
    mockGh((args) =>
      args.at(-1)?.includes("actions/runs?")
        ? {
            output: JSON.stringify({
              workflow_runs: [run("completed", "failure"), run("in_progress", null, 2)],
            }),
          }
        : undefined,
    );
    const result = waitForGithubChecks(target, { ...timing, checksTimeout: "2s" });
    await vi.advanceTimersByTimeAsync(2000);
    expect(await result).toBe(CHECKS_FAILED);
    expect(errors()).toContain("checks: timeout");
  });

  it("reports API access errors and unavailable failed logs without disclosing raw stderr", async () => {
    mockGh((args) => (args[0] === "api" ? { status: 1 } : undefined));
    const unavailable = waitForGithubChecks(target, timing);
    await vi.advanceTimersByTimeAsync(2000);
    expect(await unavailable).toBe(CHECKS_UNKNOWN);
    expect(errors()).toContain("repository access");
    expect(errors()).not.toContain("never print");
    mockGh((args) => {
      const path = args.at(-1) ?? "";
      if (path.includes("actions/runs?"))
        return { output: JSON.stringify({ workflow_runs: [run("completed", "failure")] }) };
      if (path.includes("/jobs?")) return { status: 1 };
      return undefined;
    });
    const result = waitForGithubChecks(target, timing);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await result).toBe(CHECKS_FAILED);
    expect(errors()).toContain("job details unavailable");
  });
});

describe("check wait inputs and redaction", () => {
  it.each(["0", "-1", "1.5", "NaN", "1e3", "86401", "9007199254740992", "0s", "2d", "1w", "m"])(
    "rejects duration %s",
    (checksTimeout) => {
      expect(() => checkWaitTiming({ checksTimeout })).toThrow("Check wait durations");
    },
  );
  it("accepts durations with a unit and bare seconds", () => {
    expect(
      checkWaitTiming({ checksTimeout: "1h", checksStartTimeout: "2m", checksInterval: "10" }),
    ).toEqual({ timeout: 3_600_000, startTimeout: 120_000, interval: 10_000 });
    expect(checkWaitTiming({ checksTimeout: "1d", checksInterval: "15s" })).toEqual({
      timeout: 86_400_000,
      startTimeout: 60_000,
      interval: 15_000,
    });
  });
  it.each([
    "https://user:password@github.com/owner/repo.git",
    "git@github.com:owner/repo.git",
    "ssh://git@ghe.example/owner/repo.git",
  ])("resolves the GitHub repository from %s", (endpoint) => {
    expect(githubRepository(endpoint).repo).toBe("owner/repo");
  });
  it.each([
    "/tmp/remote.git",
    "file:///tmp/remote.git",
    "https://github.com/owner/repo/extra",
    "https://github.com/owner/repo?secret=value",
  ])("rejects endpoint %s without reflecting it", (endpoint) => {
    expect(() => githubRepository(endpoint)).toThrow("unsupported push URL");
  });
  it("redacts multiline keys and declared masks before cropping", () => {
    const raw = `::add-mask::opaque-value\nopaque-value\n-----BEGIN PRIVATE KEY-----\nprivate-material\n-----END PRIVATE KEY-----\nBearer opaque-value\n${"normal\n".repeat(50)}password=private-value\n`;
    const excerpt = checkLogExcerpt(raw);
    expect(excerpt).not.toMatch(/opaque-value|private-material|private-value/u);
    expect(excerpt.split("\n").length).toBeLessThanOrEqual(40);
    expect(excerpt).toContain("[REDACTED]");
  });
  it("removes Basic authorization and encoded mask declarations", () => {
    const excerpt = checkLogExcerpt(
      "Authorization: Basic dXNlcjpwYXNzd29yZA==\n::add-mask::opaque%0Avalue\nopaque\nvalue\n",
    );
    expect(excerpt).not.toMatch(/dXNlcjpwYXNzd29yZA|opaque|value/u);
    expect(excerpt).toContain("[REDACTED]");
  });
});
