import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { appendFileSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  acquireSchedulerLockAsync,
  integrationLockTiming,
  releaseSchedulerLock,
} from "../../../src/exec/events.js";
import {
  acquireExecRunLock,
  EXEC_RUN_LOCK_TOKEN_ENV,
  releaseExecRunLock,
} from "../../../src/exec/run/lock.js";
import { gitEnvironment } from "../../../src/exec/worktree.js";
import {
  clearProjectEnv,
  git,
  onlyWorktreePath,
  PIPELINE_TEST_OPTIONS,
  PIPELINE_TEST_TIMEOUT_MS,
  readInvocations,
  readResult,
  readTaskEvents,
  removePipelineFixture,
  runExec,
  mockSelfRunArgs,
  setBehavior,
  setupPipelineRepository,
  specdojoRoot,
  uncommittedExecutionRecords,
  usePipelineE2eHooks,
  type PipelineFixture,
} from "./pipeline-e2e-fixture.js";

// PJR-Q11G（sysd-critical-flows の AC-04・AC-05）: 別々のプロセスが同じ task・同じ枠・同じ期限の
// 再開を同時に取りに行ったとき、1 つだけ通ることを確かめる。待ち時間で競合を作らず、全プロセスが
// 準備を終えてから放し、ロックを持つ側は全プロセスが取りに来るまで手放さない。どの順に進んでも
// 期待は同じなので、負荷で順番が変わっても結果は変わらない。

usePipelineE2eHooks();

const TASK_ID = "T-TEST-doc-010";
const LOADER = import.meta.resolve("tsx");
const sourceUrl = (path: string): string =>
  JSON.stringify(pathToFileURL(join(specdojoRoot, "src", path)).href);

// 読み込みを終えて "ready" を出し、stdin の "go" で一斉に CLI を呼ぶ子プロセス。
const CLI_CONTENDER = `
import { once } from "node:events";
import { Command } from ${JSON.stringify(import.meta.resolve("commander"))};
const { registerExecCommands } = await import(${sourceUrl("exec/exec.ts")});
process.argv[1] = ${JSON.stringify(join(specdojoRoot, "src", "specdojo.ts"))};
const program = new Command();
registerExecCommands(program);
process.stdout.write("contender:ready\\n");
await once(process.stdin, "data");
process.stdin.destroy();
const run = program.parseAsync(["node", "specdojo", "exec", ...process.argv.slice(2)]);
process.stdout.write("contender:started\\n");
await run;
`;

// 残り 1 つの枠を取りに行き、取れたら stdin が閉じるまで持ち続ける子プロセス。
const SLOT_CONTENDER = `
import { once } from "node:events";
const { acquireExecRunLock, releaseExecRunLock } = await import(${sourceUrl("exec/run/lock.ts")});
const [executionPath, limit] = process.argv.slice(2);
process.stdout.write("contender:ready\\n");
await once(process.stdin, "data");
const handle = await acquireExecRunLock(executionPath, {
  actor: "contender", ifBusy: "skip", join: { limit: Number(limit) },
});
process.stdout.write(handle ? "slot:acquired\\n" : "slot:busy\\n");
process.stdin.resume();
await once(process.stdin, "end");
if (handle) releaseExecRunLock(handle);
`;

type Contender = {
  child: ChildProcessWithoutNullStreams;
  output: () => string;
  waitFor: (pattern: RegExp) => Promise<void>;
  exit: Promise<number | null>;
};

describe("contending exec processes of one checkout", PIPELINE_TEST_OPTIONS, () => {
  let fixture: PipelineFixture;
  let worktreeBase: string;
  let contenders: Contender[] = [];

  beforeEach(() => {
    fixture = setupPipelineRepository();
    worktreeBase = mkdtempSync(join(tmpdir(), "specdojo-contending-wt-"));
    // ロックの置き場を設定から解決するため、このプロセスも対象のリポジトリで動かす。
    clearProjectEnv();
    process.chdir(fixture.repo);
  });

  afterEach(async () => {
    for (const { child } of contenders) if (child.exitCode === null) child.kill();
    await Promise.all(contenders.map((contender) => contender.exit));
    contenders = [];
    await removePipelineFixture(fixture, worktreeBase);
  }, PIPELINE_TEST_TIMEOUT_MS);

  function start(script: string, args: string[], env: NodeJS.ProcessEnv = {}): Contender {
    const path = join(fixture.agentFixtureDir, "contender.mjs");
    writeFileSync(path, script, "utf8");
    const child = spawn(process.execPath, ["--import", LOADER, path, ...args], {
      cwd: fixture.repo,
      env: { ...gitEnvironment(), [EXEC_RUN_LOCK_TOKEN_ENV]: undefined, ...env },
      stdio: "pipe",
    });
    let text = "";
    const listeners = new Set<() => void>();
    const append = (chunk: Buffer): void => {
      text += chunk.toString();
      for (const listener of listeners) listener();
    };
    child.stdout.on("data", append);
    child.stderr.on("data", append);
    const exit = new Promise<number | null>((resolve) => child.once("close", resolve));
    const contender: Contender = {
      child,
      exit,
      output: () => text,
      waitFor: (pattern) =>
        new Promise((resolve, reject) => {
          const check = (): void => {
            if (!pattern.test(text)) return;
            listeners.delete(check);
            resolve();
          };
          listeners.add(check);
          check();
          void exit.then(() => {
            if (listeners.has(check)) reject(new Error(`exited before ${pattern}:\n${text}`));
          });
        }),
    };
    contenders.push(contender);
    return contender;
  }

  async function release(all: Contender[]): Promise<void> {
    await Promise.all(all.map((contender) => contender.waitFor(/contender:ready/)));
    for (const { child } of all) child.stdin.write("go\n");
  }

  it("lets exactly one of the simultaneous claims of the same task through", async () => {
    const schedulePath = join(fixture.repo, "schedule");
    const actors = ["local-gemma-executor", "cloud-expert-executor", "legacy-edit-agent"];
    // ロックを先に持ち、全員が claim を始めるまで誰にも状態を読ませない。
    const lock = await acquireSchedulerLockAsync(schedulePath, {
      actor: "barrier",
      ...integrationLockTiming(),
    });
    let claims: Contender[];
    try {
      claims = actors.map((actor) =>
        start(CLI_CONTENDER, [
          ...["claim", "--project", "test", "--task", TASK_ID, "--by", actor],
          ...["--lock-timeout-ms", String(PIPELINE_TEST_TIMEOUT_MS)],
        ]),
      );
      await release(claims);
      await Promise.all(claims.map((claim) => claim.waitFor(/contender:started/)));
      expect(readTaskEvents(fixture, TASK_ID)).toEqual([]);
    } finally {
      releaseSchedulerLock(lock);
    }

    const codes = await Promise.all(claims.map((claim) => claim.exit));

    const log = claims.map((claim) => claim.output()).join("\n---\n");
    expect([...codes].sort(), log).toEqual([0, 1, 1]);
    const events = readTaskEvents(fixture, TASK_ID);
    expect(events).toMatchObject([{ type: "claim", by: actors[codes.indexOf(0)] }]);
    for (const [index, claim] of claims.entries()) {
      if (codes[index] === 1) {
        expect(claim.output()).toContain(`Cannot claim ${TASK_ID}: task already doing: ${TASK_ID}`);
      }
    }
  });

  it("gives the last run slot to exactly one of the simultaneous joining runs", async () => {
    // 全体の枠（run.max_concurrent_runs）が 3 のとき、主の run と合流の枠 2 つになる。
    const joinLimit = 2;
    const primary = await acquireExecRunLock(fixture.executionPath, {
      actor: "primary",
      ifBusy: "fail",
      shareable: true,
    });
    const joined = await acquireExecRunLock(fixture.executionPath, {
      actor: "joined",
      ifBusy: "fail",
      join: { limit: joinLimit },
    });
    try {
      const runs = Array.from({ length: 4 }, () =>
        start(SLOT_CONTENDER, [fixture.executionPath, String(joinLimit)]),
      );
      await release(runs);
      await Promise.all(runs.map((run) => run.waitFor(/slot:(acquired|busy)/)));

      expect(runs.filter((run) => run.output().includes("slot:acquired"))).toHaveLength(1);
      expect(runs.filter((run) => run.output().includes("slot:busy"))).toHaveLength(3);
      for (const { child } of runs) child.stdin.end();
      expect(await Promise.all(runs.map((run) => run.exit))).toEqual([0, 0, 0, 0]);
    } finally {
      releaseExecRunLock(joined!);
      releaseExecRunLock(primary!);
    }
  });

  // 利用制限で延期された task を作り、記録された再開の時刻が過ぎるまで待つ。
  async function deferUntilDue(): Promise<void> {
    const defaults = join(fixture.repo, ".specdojo", "exec-defaults.yaml");
    appendFileSync(
      defaults,
      [
        "rate_limit_policy:",
        "  cooldown_seconds: { rate_limit: 1 }",
        "  on_non_critical: { action: skip }",
        "  on_critical:",
        "    action: try_next",
        "    retry:",
        "      max_attempts: 1",
        "      initial_wait_seconds: 1",
        "      backoff_multiplier: 1",
        "      max_wait_seconds: 1",
        "    on_exhausted: block",
        "",
      ].join("\n"),
      "utf8",
    );
    git(fixture.repo, "commit", "-am", "set a cooldown");
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    mockSelfRunArgs();
    setBehavior(fixture.behaviorPath, {
      "local-gemma-executor": { role: "executor", kind: "rate_limit" },
    });
    await runExec([
      ...["run", "--project", "test", "--task", TASK_ID],
      ...["--worktree", "--worktree-base", worktreeBase],
    ]);
    vi.restoreAllMocks();
    const block = readTaskEvents(fixture, TASK_ID).find((event) => event.type === "block");
    expect(block?.meta).toMatchObject({ limit_auto_resume: "true", limit_retryable: "true" });
    expect(onlyWorktreePath(worktreeBase)).toContain(TASK_ID);
    const resumeAt = Date.parse(String(block?.meta?.limit_resume_at));
    while (Date.now() <= resumeAt) await new Promise((resolve) => setTimeout(resolve, 50));
    setBehavior(fixture.behaviorPath, {
      "local-gemma-executor": {
        role: "executor",
        kind: "resume_ok",
        artifactPath: "docs/test/doc.md",
      },
    });
  }

  it.each([
    { name: "that wait for the project run lock", inherit: false },
    { name: "that share the run lock of one parent", inherit: true },
  ])("resumes a due task once for simultaneous resumes $name", async ({ inherit }) => {
    await deferUntilDue();
    const schedulePath = join(fixture.repo, "schedule");
    const runLock = await acquireExecRunLock(fixture.executionPath, {
      actor: "barrier",
      ifBusy: "fail",
    });
    const schedulerLock = inherit
      ? await acquireSchedulerLockAsync(schedulePath, {
          actor: "barrier",
          ...integrationLockTiming(),
        })
      : undefined;
    let resumes: Contender[] = [];
    let codes: Array<number | null>;
    try {
      resumes = [1, 2].map(() =>
        start(
          CLI_CONTENDER,
          [
            ...["resume", "--project", "test", "--due", "--if-busy", "wait"],
            ...["--worktree-base", worktreeBase],
          ],
          inherit ? { [EXEC_RUN_LOCK_TOKEN_ENV]: runLock!.token } : {},
        ),
      );
      await release(resumes);
      await Promise.all(
        resumes.map((resume) =>
          resume.waitFor(inherit ? /contender:started/ : /exec busy — waiting/),
        ),
      );
      expect(readTaskEvents(fixture, TASK_ID).map((event) => event.type)).not.toContain("unblock");
      // どちらのロックも、2 つの再開がそろってから放す。親の lock を継ぐ場合は最後まで持つ。
      if (schedulerLock) releaseSchedulerLock(schedulerLock);
      else releaseExecRunLock(runLock!);
      codes = await Promise.all(resumes.map((resume) => resume.exit));
    } finally {
      if (schedulerLock) releaseSchedulerLock(schedulerLock);
      releaseExecRunLock(runLock!);
    }

    const log = resumes.map((resume) => resume.output()).join("\n---\n");
    expect(codes, log).toEqual([0, 0]);
    expect(
      resumes.filter((resume) => resume.output().includes("1 due deferred-limit task(s)")),
      log,
    ).toHaveLength(1);
    expect(
      resumes.filter((resume) => resume.output().includes("no due deferred-limit tasks")),
      log,
    ).toHaveLength(1);
    expect(
      readTaskEvents(fixture, TASK_ID)
        .map((event) => event.type)
        .sort(),
    ).toEqual(["block", "claim", "complete", "unblock"]);
    // 延期の前の 1 回と、再開の 1 回だけ。
    expect(
      readInvocations(fixture.logPath).filter((invocation) => invocation.role === "executor"),
    ).toHaveLength(2);
    expect(readResult(fixture, TASK_ID)).toContain("status: complete");
    expect(uncommittedExecutionRecords(fixture.repo)).toEqual([]);
  });
});
