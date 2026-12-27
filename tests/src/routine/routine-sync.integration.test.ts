// PJR-EKTN: isolated occurrence leases and daily report publication against a bare remote.
// 手元の bare リポジトリを remote にし、2 つの複製（clone）から同じ回を流して確かめる。
import { spawn, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { writeWatchEvents } from "../../../src/exec/watch-events.js";
import { readWatchEvents } from "../../../src/exec/watch-scan.js";
import { EXEC_RUN_LOCK_TOKEN_ENV, execRunLockPath } from "../../../src/exec/run/lock.js";
import { releaseLock, tryCreateLock } from "../../../src/shared/cross-process-lock.js";
import { gitEnvironment } from "../../../src/shared/git.js";
import { gitignorePatternsForLayouts } from "../../../src/shared/specdojo-gitignore.js";
import { dump } from "../../../src/shared/yaml.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const cli = join(root, "src/specdojo.ts");
const PROJECT = "test";
const DEVELOP = "project/test/develop";
const ROUTINE_BRANCH = "project/test/sync/routine";
const REPORT_BRANCH = `${ROUTINE_BRANCH}-reports`;
const LEASES = "execution/routines/leases/rtn-fixture";
const REPORT = "execution/reports/fixture/report.md";
const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function git(cwd: string, ...args: string[]): string {
  const result = spawnSync("git", args, { cwd, encoding: "utf8", env: gitEnvironment() });
  if (result.status !== 0) throw new Error(`${args.join(" ")}: ${result.stdout}\n${result.stderr}`);
  return result.stdout.trimEnd();
}

function write(path: string, value: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, value);
}

function config(sync: boolean): string {
  return JSON.stringify({
    version: 1,
    current_project: PROJECT,
    projects: {
      [PROJECT]: {
        jobs_path: "jobs",
        schedule_path: "schedule",
        execution_path: "execution",
        routines_path: "routines",
        project_register_path: "register",
        ...(sync ? { sync: { enabled: true } } : {}),
      },
    },
  });
}

/**
 * A bare remote and the first clone. The routine runs a command job that marks the clone it ran
 * in (`ran`, outside the routine records) and writes a report under `execution/reports/`.
 */
function fixture(
  options: {
    sync?: boolean;
    leaseTtl?: string;
    lease?: boolean;
    sleepSeconds?: number;
    // `task.command` instead of `task.steps`: a busy project skips the Job instead of waiting.
    singleCommand?: boolean;
  } = {},
) {
  const command = `${options.sleepSeconds ? `sleep ${options.sleepSeconds}; ` : ""}echo ran > ran; mkdir -p execution/reports/fixture; echo "report of $SPECDOJO_ROUTINE_HOST" > ${REPORT}`;
  const sync = options.sync ?? true;
  const parent = mkdtempSync(join(tmpdir(), "specdojo-routine-sync-"));
  dirs.push(parent);
  const remote = join(parent, "remote.git");
  const first = join(parent, "a");
  git(parent, "init", "--bare", remote);
  mkdirSync(first);
  git(first, "init", "-b", DEVELOP);
  write(join(first, ".specdojo/specdojo.config.json"), config(sync));
  write(join(first, ".gitignore"), "node_modules\nran\nexecution/runs/\n**/generated/\n");
  write(join(first, "register/.keep"), "");
  write(join(first, "schedule/.keep"), "");
  write(
    join(first, "jobs/job-fixture.yaml"),
    dump({
      id: "job-fixture",
      name: "Fixture",
      task: {
        mode: "command",
        ...(options.singleCommand ? { command } : { steps: [{ id: "mark", command }] }),
      },
      run: { idempotency_key: "{{job_id}}:{{scheduled_at}}" },
    }),
  );
  write(
    join(first, "routines/rtn-fixture.yaml"),
    dump({
      id: "rtn-fixture",
      name: "Fixture",
      interval: "1d",
      action: { kind: "job", job: "job-fixture" },
      policy: {
        ...(options.leaseTtl ? { lease_ttl: options.leaseTtl } : {}),
        ...(options.lease !== undefined ? { lease: options.lease } : {}),
      },
    }),
  );
  git(first, "add", ".");
  git(first, "commit", "-m", "test: initial repository");
  git(first, "remote", "add", "origin", remote);
  git(first, "push", "origin", DEVELOP);
  if (sync) {
    // register and exec-events exist from the start; the routine branch is created on first use.
    for (const kind of ["register", "exec-events"]) {
      git(first, "push", "origin", `${DEVELOP}:refs/heads/project/test/sync/${kind}`);
    }
  }
  symlinkSync(join(root, "node_modules"), join(first, "node_modules"), "dir");
  return { parent, remote, first };
}

function cloneOf(parent: string, remote: string, name: string): string {
  const clone = join(parent, name);
  git(parent, "clone", "--branch", DEVELOP, remote, clone);
  symlinkSync(join(root, "node_modules"), join(clone, "node_modules"), "dir");
  return clone;
}

function routineRun(
  repo: string,
  host: string,
  args: string[] = [],
): Promise<{ code: number | null; output: string }> {
  return runCli(repo, host, ["routine", "run", "--id", "rtn-fixture", ...args]);
}

function runCli(
  repo: string,
  host: string,
  args: string[],
): Promise<{ code: number | null; output: string }> {
  return new Promise((resolveRun, reject) => {
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      ...gitEnvironment(),
      XDG_STATE_HOME: join(repo, "..", `state-${host}`),
      SPECDOJO_ROUTINE_HOST: host,
    };
    delete env[EXEC_RUN_LOCK_TOKEN_ENV];
    delete env.SPECDOJO_ROOT;
    const child = spawn(process.execPath, ["--import", "tsx", cli, ...args], {
      cwd: repo,
      env: { ...env, SPECDOJO_PROJECT: PROJECT },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "";
    child.stdout.on("data", (chunk: Buffer) => (output += chunk.toString()));
    child.stderr.on("data", (chunk: Buffer) => (output += chunk.toString()));
    child.on("error", reject);
    child.on("close", (code) => resolveRun({ code, output }));
  });
}

function remoteLeases(remote: string): Array<Record<string, unknown>> {
  const listing = spawnSync("git", ["ls-tree", "-r", "--name-only", ROUTINE_BRANCH, "--", LEASES], {
    cwd: remote,
    encoding: "utf8",
    env: gitEnvironment(),
  });
  return listing.stdout
    .split("\n")
    .filter(Boolean)
    .map(
      (path) =>
        JSON.parse(git(remote, "show", `${ROUTINE_BRANCH}:${path}`)) as Record<string, unknown>,
    );
}

/** Puts a lease mark directly on the remote routine branch, as another machine would. */
function pushLease(parent: string, remote: string, lease: Record<string, unknown>): void {
  const scratch = join(parent, `scratch-${Date.now()}`);
  git(parent, "clone", "--branch", ROUTINE_BRANCH, remote, scratch);
  const slot = String(lease.slot).replace(/[-:]/g, "");
  write(join(scratch, LEASES, `${slot}.json`), `${JSON.stringify(lease, null, 2)}\n`);
  git(scratch, "add", ".");
  git(scratch, "commit", "-m", "test: lease from another machine");
  git(scratch, "push", "origin", ROUTINE_BRANCH);
}

function currentSlot(): string {
  const day = 24 * 60 * 60 * 1000;
  return new Date(Math.floor(Date.now() / day) * day).toISOString().replace(/\.\d{3}Z$/, "Z");
}

describe("routine sync branch (PJR-XZZM)", () => {
  it("runs a contended occurrence on exactly one of two clones and publishes only lease marks", async () => {
    const { parent, remote, first } = fixture();
    const second = cloneOf(parent, remote, "b");

    const [a, b] = await Promise.all([routineRun(first, "host-a"), routineRun(second, "host-b")]);

    expect(a.code, a.output).toBe(0);
    expect(b.code, b.output).toBe(0);
    const ran = [first, second].filter((repo) => existsSync(join(repo, "ran")));
    expect(ran, `${a.output}\n---\n${b.output}`).toHaveLength(1);
    const leases = remoteLeases(remote);
    expect(leases).toHaveLength(1);
    expect(leases[0]).toMatchObject({
      routine_id: "rtn-fixture",
      state: "done",
      result: "success",
    });
    const winner = ran[0] === first ? "host-a" : "host-b";
    expect(leases[0]!.host).toBe(winner);
    expect(
      git(remote, "ls-tree", "-r", "--name-only", ROUTINE_BRANCH, "--", "execution/reports"),
    ).toBe("");
    expect(readFileSync(join(ran[0]!, REPORT), "utf8").trim()).toBe(`report of ${winner}`);
    const changed = git(remote, "log", "--format=", "--name-only", `${DEVELOP}..${ROUTINE_BRANCH}`)
      .split("\n")
      .filter(Boolean);
    expect(changed).toHaveLength(2);
    expect(changed.every((path) => path.startsWith(`${LEASES}/`))).toBe(true);
    expect((ran[0] === first ? b : a).output).toMatch(
      /skipped rtn-fixture: occurrence .* (taken|completed) by/,
    );
  }, 240_000);

  it("skips a completed occurrence and runs it again only with --force, which is recorded", async () => {
    const { first, remote } = fixture();
    expect((await routineRun(first, "host-a")).code).toBe(0);
    rmSync(join(first, "ran"));

    const again = await routineRun(first, "host-a");
    expect(again.output).toMatch(/completed by host-a/);
    expect(existsSync(join(first, "ran"))).toBe(false);

    const forced = await routineRun(first, "host-a", ["--force"]);
    expect(forced.code, forced.output).toBe(0);
    expect(existsSync(join(first, "ran"))).toBe(true);
    expect(remoteLeases(remote)[0]).toMatchObject({ state: "done", forced: true });
  }, 240_000);

  it("takes over an occurrence whose running mark has expired, but not one still running", async () => {
    const { parent, remote, first } = fixture({ leaseTtl: "1h" });
    // The first run creates the routine branch; drop its mark and replace it with others.
    expect((await routineRun(first, "host-a", ["--force"])).code).toBe(0);
    const second = cloneOf(parent, remote, "b");
    const slot = currentSlot();
    const base = { v: 1, routine_id: "rtn-fixture", slot, pid: 1, token: "t" };

    pushLease(parent, remote, {
      ...base,
      state: "running",
      host: "host-gone",
      acquired_at: "2000-01-01T00:00:00Z",
      expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    });
    const held = await routineRun(second, "host-b");
    expect(held.output).toMatch(/taken by host-gone/);
    expect(existsSync(join(second, "ran"))).toBe(false);

    pushLease(parent, remote, {
      ...base,
      state: "running",
      host: "host-gone",
      acquired_at: "2000-01-01T00:00:00Z",
      expires_at: "2000-01-01T01:00:00Z",
    });
    const taken = await routineRun(second, "host-b");
    expect(taken.code, taken.output).toBe(0);
    expect(existsSync(join(second, "ran"))).toBe(true);
    expect(remoteLeases(remote)[0]).toMatchObject({ host: "host-b", state: "done" });
  }, 240_000);

  it("does not run when the remote cannot be reached and leaves a warning", async () => {
    const { parent, first } = fixture();
    git(first, "remote", "set-url", "origin", join(parent, "missing.git"));

    const result = await routineRun(first, "host-a");

    expect(result.code, result.output).toBe(0);
    expect(existsSync(join(first, "ran"))).toBe(false);
    expect(result.output).toMatch(
      /warning: \[routine\] rtn-fixture: occurrence .* not run: routine sync branch unavailable/,
    );
    const history = readdirSync(join(parent, "state-host-a"), { recursive: true }).find((name) =>
      String(name).endsWith("routine-runs.jsonl"),
    );
    const entry = JSON.parse(
      readFileSync(join(parent, "state-host-a", String(history)), "utf8").trim(),
    ) as Record<string, unknown>;
    expect(entry).toMatchObject({ result: "skipped", skip_reason: "lease", retry_pending: true });
  }, 240_000);

  it("writes the records in the working tree when sync is disabled", async () => {
    const { first, remote } = fixture({ sync: false });

    const result = await routineRun(first, "host-a");

    expect(result.code, result.output).toBe(0);
    expect(existsSync(join(first, "ran"))).toBe(true);
    expect(readFileSync(join(first, REPORT), "utf8").trim()).toBe("report of host-a");
    expect(git(remote, "branch", "--list", ROUTINE_BRANCH)).toBe("");
  }, 240_000);

  it("takes the published records in with branch-merge and removes the working-tree copies", async () => {
    const { first } = fixture();
    expect((await routineRun(first, "host-a")).code).toBe(0);
    expect(git(first, "status", "--porcelain", "--", REPORT)).toMatch(/^\?\? /);
    const leaseCommits = git(first, "ls-remote", "origin", `refs/heads/${ROUTINE_BRANCH}`).split(
      "\t",
    )[0]!;
    const published = await runCli(first, "host-a", ["routine", "publish", "--date", "2026-12-12"]);
    expect(published.code, published.output).toBe(0);

    const merge = spawnSync(
      process.execPath,
      ["--import", "tsx", cli, "register", "branch-merge", "--project", PROJECT],
      { cwd: first, encoding: "utf8", env: { ...process.env, ...gitEnvironment() } },
    );

    expect(merge.status, `${merge.stdout}${merge.stderr}`).toBe(0);
    expect(merge.stdout).toContain(`Merged register branch. [${REPORT_BRANCH}]`);
    expect(git(first, "rev-list", "HEAD").split("\n")).not.toContain(leaseCommits);
    expect(git(first, "log", "--format=%s", "HEAD")).not.toMatch(/chore\(routine\): (take|record)/);
    expect(git(first, "status", "--porcelain", "--", "execution/reports")).toBe("");
    expect(git(first, "ls-files", "--", REPORT)).toBe(REPORT);
  }, 240_000);
  it("runs lease-free routines with no remote lease commits, including when the remote is unavailable", async () => {
    const { parent, remote, first } = fixture({ lease: false });
    const before = git(remote, "show-ref");
    const run = await routineRun(first, "host-a");
    expect(run.code, run.output).toBe(0);
    expect(git(remote, "show-ref")).toBe(before);
    expect(existsSync(join(first, "ran"))).toBe(true);
    git(first, "remote", "set-url", "origin", join(parent, "missing.git"));
    const offline = await routineRun(first, "host-a", ["--force"]);
    expect(offline.code, offline.output).toBe(0);
    expect(offline.output).not.toContain("routine sync branch unavailable");
    expect(git(remote, "show-ref")).toBe(before);
  }, 240_000);

  it("freezes one report commit per day across clones and leaves later reports for the next day", async () => {
    const { parent, remote, first } = fixture({ lease: false });
    const second = cloneOf(parent, remote, "b");
    expect((await routineRun(first, "host-a")).code).toBe(0);
    expect((await routineRun(second, "host-b")).code).toBe(0);
    const publish = (repo: string, host: string, date: string) =>
      runCli(repo, host, ["routine", "publish", "--date", date]);
    const results = await Promise.all([
      publish(first, "host-a", "2026-12-12"),
      publish(second, "host-b", "2026-12-12"),
    ]);
    for (const result of results) expect(result.code, result.output).toBe(0);
    expect(git(remote, "rev-list", "--count", `${DEVELOP}..${REPORT_BRANCH}`)).toBe("1");
    const head = git(remote, "rev-parse", REPORT_BRANCH);
    write(join(first, "execution/reports/later.md"), "later\n");
    expect((await publish(first, "host-a", "2026-12-12")).code).toBe(0);
    expect(git(remote, "rev-parse", REPORT_BRANCH)).toBe(head);
    expect((await publish(first, "host-a", "2026-12-13")).code).toBe(0);
    expect(git(remote, "rev-list", "--count", `${DEVELOP}..${REPORT_BRANCH}`)).toBe("2");
    expect(git(remote, "show", `${REPORT_BRANCH}:execution/reports/later.md`)).toBe("later");
    expect(git(remote, "branch", "--list", ROUTINE_BRANCH)).toBe("");
  }, 240_000);

  it("does not publish local-state reports excluded by the default .gitignore", async () => {
    const { first, remote } = fixture({ lease: false });
    const patterns = gitignorePatternsForLayouts([
      { projectPaths: [], executionPath: "execution" },
    ]);
    const gitignore = join(first, ".gitignore");
    writeFileSync(gitignore, `${readFileSync(gitignore, "utf8")}${patterns.join("\n")}\n`);
    const local = [
      "execution/reports/watch-scan/scan.md",
      "execution/reports/night-orchestrator/night.md",
      "execution/reports/trace-stale/stale.md",
    ];
    for (const path of local) write(join(first, path), "local\n");
    write(join(first, "execution/reports/shared.md"), "shared\n");
    const status = git(first, "status", "--porcelain", "-uall", "--", "execution/reports");
    for (const path of local) expect(status).not.toContain(path);
    const result = await runCli(first, "host-a", ["routine", "publish", "--date", "2026-12-13"]);
    expect(result.code, result.output).toBe(0);
    const published = git(remote, "ls-tree", "-r", "--name-only", REPORT_BRANCH);
    expect(published).toContain("execution/reports/shared.md");
    for (const path of local) expect(published).not.toContain(path);
  }, 240_000);

  it("keeps completed occurrences beyond the lease TTL and the old 30 day pruning window", async () => {
    const { parent, remote, first } = fixture();
    expect((await routineRun(first, "host-a")).code).toBe(0);
    pushLease(parent, remote, {
      v: 1,
      routine_id: "rtn-fixture",
      slot: "2000-01-01T00:00:00Z",
      state: "done",
      host: "old-host",
      pid: 1,
      token: "old",
      acquired_at: "2000-01-01T00:00:00Z",
      expires_at: "2000-01-01T01:00:00Z",
      completed_at: "2000-01-01T00:30:00Z",
      result: "success",
    });
    expect((await routineRun(first, "host-a", ["--force"])).code).toBe(0);
    expect(remoteLeases(remote).some((lease) => lease.slot === "2000-01-01T00:00:00Z")).toBe(true);
  }, 240_000);

  it("keeps local watch events readable by scans and exec watch without publishing them", async () => {
    const { first, remote } = fixture();
    const event = {
      v: 1 as const,
      ts: "2026-12-12T00:00:00Z",
      event: "cleared" as const,
      key: "register-item:PJR-AAAA:waiting:2026-12-11T00:00:00Z",
      target: { kind: "register-item" as const, id: "PJR-AAAA" },
      state: "done",
      by: "watch-scan",
    };
    const files = writeWatchEvents(join(first, "execution"), [event]);
    write(join(first, "execution/watch/diagnoses/fixture.json"), "{}\n");
    expect((await routineRun(first, "host-a")).code).toBe(0);
    expect(readWatchEvents(join(first, "execution")).lines).toEqual([event]);
    const watched = await runCli(first, "host-a", [
      "exec",
      "watch",
      "--event",
      "cleared",
      "--since",
      "2026-12-11T00:00:00Z",
      "--timeout",
      "1s",
    ]);
    expect(watched.code, watched.output).toBe(0);
    expect(watched.output).toContain("cleared PJR-AAAA");
    expect(existsSync(files[0]!)).toBe(true);
    expect(
      git(remote, "ls-tree", "-r", "--name-only", ROUTINE_BRANCH, "--", "execution/watch"),
    ).toBe("");
    expect(git(first, "ls-files", "execution/watch", "execution/runs/job")).toBe("");
  }, 240_000);
});

/** The file `name` in the local state of `host` (the directory is keyed by hashes). */
function stateFile(parent: string, host: string, name: string): string | undefined {
  const base = join(parent, `state-${host}`);
  if (!existsSync(base)) return undefined;
  const found = readdirSync(base, { recursive: true }).find(
    (entry) => String(entry).split(/[\\/]/).at(-1) === name,
  );
  return found ? join(base, String(found)) : undefined;
}

async function waitFor(check: () => boolean, timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (check()) return true;
    await new Promise((resolveWait) => setTimeout(resolveWait, 100));
  }
  return check();
}

describe("routine busy skip and run lock (PJR-GCW9)", () => {
  it("leaves no completion mark for a busy skip, so the next run --due runs the occurrence", async () => {
    const { first, remote } = fixture({ singleCommand: true });
    // Another exec run of the same project holds the run lock.
    const lockDir = execRunLockPath(join(first, "execution"));
    mkdirSync(dirname(lockDir), { recursive: true });
    const busy = tryCreateLock(lockDir, { actor: "test" });
    expect(busy).not.toBeNull();
    let skipped: { code: number | null; output: string };
    try {
      skipped = await runCli(first, "host-a", ["routine", "run", "--due"]);
    } finally {
      releaseLock(busy!);
    }
    expect(skipped.code, skipped.output).toBe(0);
    expect(skipped.output).toContain("busy skip 1/24");
    expect(existsSync(join(first, "ran"))).toBe(false);
    // The occurrence is neither completed nor still taken on the remote.
    expect(remoteLeases(remote)).toEqual([]);

    const retried = await runCli(first, "host-a", ["routine", "run", "--due"]);
    expect(retried.code, retried.output).toBe(0);
    expect(retried.output).not.toMatch(/completed by/);
    expect(existsSync(join(first, "ran"))).toBe(true);
    expect(remoteLeases(remote)).toMatchObject([{ state: "done", result: "success" }]);
  }, 240_000);

  it("keeps the lock of a long run and the records another run wrote meanwhile", async () => {
    const { parent, first } = fixture({ sync: false, sleepSeconds: 20 });
    const long = routineRun(first, "host-a");
    const running = await waitFor(() => {
      const path = stateFile(parent, "host-a", "routine-state.json");
      return path !== undefined && readFileSync(path, "utf8").includes('"running"');
    }, 120_000);
    expect(running).toBe(true);
    const statePath = stateFile(parent, "host-a", "routine-state.json")!;
    const lockDir = join(dirname(statePath), ".locks", "routine-run.lock");
    expect(existsSync(lockDir)).toBe(true);

    // A record of another run, written while the long run works.
    const other = { last_run: "2026-12-26T00:00:00Z", last_result: "success" };
    const state = JSON.parse(readFileSync(statePath, "utf8")) as {
      routines: Record<string, unknown>;
    };
    writeFileSync(
      statePath,
      JSON.stringify({ routines: { ...state.routines, "rtn-other": other } }),
    );
    // The lock was created more than an hour ago, and its owner is still alive.
    const old = new Date(Date.now() - 2 * 60 * 60 * 1000);
    utimesSync(lockDir, old, old);
    await waitFor(() => Date.now() - statSync(lockDir).mtimeMs < 30_000, 10_000);

    const second = await routineRun(first, "host-a");
    expect(second.output).toContain("Another routine run is in progress");
    expect(second.code, second.output).toBe(1);
    expect(existsSync(join(first, "ran"))).toBe(false);

    const finished = await long;
    expect(finished.code, finished.output).toBe(0);
    expect(existsSync(join(first, "ran"))).toBe(true);
    expect(existsSync(lockDir)).toBe(false);
    const after = JSON.parse(readFileSync(statePath, "utf8")) as {
      routines: Record<string, Record<string, unknown>>;
    };
    expect(after.routines["rtn-other"]).toEqual(other);
    expect(after.routines["rtn-fixture"]).toMatchObject({ last_result: "success" });
  }, 240_000);
});
