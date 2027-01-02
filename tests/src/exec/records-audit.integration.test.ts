import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Command } from "commander";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerExecCommands } from "../../../src/exec/exec.js";
import type { RecordsAuditReport } from "../../../src/exec/records-audit.js";
import { gitOutput } from "../../../src/exec/worktree.js";
import { unionRegisterEventLogs } from "../../../src/register/event-merge.js";
import { registerRegisterCommands } from "../../../src/register/register.js";

const PROJECT = "sample";
/** A reserved actor, so that the fixture needs no member list. */
const ACTOR = "specdojo-orchestrator";
const DEVELOP = "project/sample/develop";
const REGISTER = "docs/sample/controls/project-register";
const EVENTS = "docs/sample/execution/exec/events";
const RUNS = "docs/sample/execution/runs/schedule";
const CLAIM = `${EVENTS}/T-DOC-010/20270101T000000Z-0a1b2c3d.json`;
const TICKET = `${REGISTER}/pjr-ab12-first-item.md`;
const LOG = `${REGISTER}/events/pjr-ab12.yaml`;
const LAST_EVENT = /\n- v: 1\n(?![\s\S]*\n- v: 1\n)[\s\S]*$/;
const ENV_KEYS = ["SPECDOJO_PROJECT", "SPECDOJO_SCHEDULE_PATH", "SPECDOJO_EXECUTION_PATH"];

const originalCwd = process.cwd();
let root: string;
let output: string[];

const path = (relative: string): string => join(root, relative);
const read = (relative: string): string => readFileSync(path(relative), "utf8");
function write(relative: string, content: string): void {
  mkdirSync(dirname(path(relative)), { recursive: true });
  writeFileSync(path(relative), content, "utf8");
}
/** Edit a file without the CLI. */
function edit(relative: string, from: string | RegExp, to: string): void {
  const before = read(relative);
  const after = before.replace(from, to);
  expect(after).not.toBe(before);
  write(relative, after);
}

const git = (...args: string[]): string => gitOutput(root, args).trim();
function commit(message: string): void {
  git("add", "-A");
  git("commit", "-q", "-m", message);
}

async function specdojo(...args: string[]): Promise<string> {
  output = [];
  process.exitCode = undefined;
  const program = new Command().exitOverride();
  registerExecCommands(program);
  registerRegisterCommands(program);
  await program.parseAsync([...args, "--project", PROJECT], { from: "user" });
  return output.join("");
}
/** An operation of the CLI that is expected to succeed. */
async function operate(...args: string[]): Promise<void> {
  const text = await specdojo(...args);
  expect(process.exitCode, text).toBeUndefined();
}
async function audit(base = "v1"): Promise<RecordsAuditReport> {
  const report = JSON.parse(
    await specdojo("exec", "records", "audit", "--base", base, "--json"),
  ) as RecordsAuditReport;
  expect(process.exitCode).toBe(report.violations.length > 0 ? 1 : undefined);
  return report;
}

const execEvent = (type: string, ts: string, by = "indie", task = "T-DOC-010"): string =>
  `${JSON.stringify({ v: 1, ts, type, task_id: task, by, msg: type }, null, 2)}\n`;

function writeRun(
  task: string,
  name: string,
  stage: string,
  startedAt: string,
  endedAt: string,
): void {
  const status = stage === "succeeded" ? "complete" : "pending";
  write(
    `${RUNS}/${task}/${name}/result.md`,
    `---\nspecdojo:\n  type: exec-result\n  task_id: ${task}\n  status: ${status}\n  started_at: "${startedAt}"\n---\n\n# Result\n`,
  );
  write(
    `${RUNS}/${task}/${name}/pipeline-state.json`,
    JSON.stringify({
      stages: { executor: { status: stage, started_at: startedAt, completed_at: endedAt } },
    }),
  );
}

beforeEach(async () => {
  output = [];
  root = mkdtempSync(join(tmpdir(), "specdojo-records-audit-"));
  for (const key of ENV_KEYS) vi.stubEnv(key, undefined);
  write(
    ".specdojo/specdojo.config.json",
    JSON.stringify({
      version: 1,
      current_project: PROJECT,
      projects: {
        [PROJECT]: {
          base_path: "docs/sample",
          schedule_path: "schedule",
          execution_path: "execution",
          project_register_path: "controls/project-register",
        },
      },
    }),
  );
  mkdirSync(path(REGISTER), { recursive: true });
  mkdirSync(path("docs/sample/schedule"), { recursive: true });
  cpSync(join(originalCwd, "docs/ja/specdojo/templates"), path("docs/ja/specdojo/templates"), {
    recursive: true,
  });
  process.chdir(root);
  git("init", "-q", "-b", DEVELOP);
  for (const stream of [process.stdout, process.stderr])
    vi.spyOn(stream, "write").mockImplementation((chunk) => {
      output.push(String(chunk));
      return true;
    });

  const add = ["register", "add", "--type", "todo", "--by", ACTOR, "--owner", "indie"];
  await operate(
    ...[...add, "--id", "PJR-AB12", "--title", "First item", "--topic", "first-item"],
    ...["--description", "What to do"],
  );
  await operate(
    ...[...add, "--id", "PJR-CD34", "--title", "Second item", "--topic", "second-item"],
    ...["--depends-on", "PJR-AB12"],
  );
  await operate(
    ...["register", "update", "--id", "PJR-AB12", "--priority", "high"],
    ...["--by", ACTOR, "--reason", "needed sooner"],
  );
  write(CLAIM, execEvent("claim", "2027-01-01T00:00:00Z"));
  commit("release");
  git("tag", "v1");
});

afterEach(() => {
  process.chdir(originalCwd);
  process.exitCode = undefined;
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  rmSync(root, { recursive: true, force: true });
});

describe("exec records audit finds records changed without the CLI (SAC-INT-08)", () => {
  it.each([
    {
      name: "A: the status of a ticket",
      tamper: () => edit(TICKET, "item_status: open", "item_status: done"),
      expected: { kind: "change-unrecorded", id: "PJR-AB12", file: TICKET },
      detail: "status: open -> done without an event",
    },
    {
      name: "B: the owner of a ticket",
      tamper: () => edit(TICKET, "owner: indie", "owner: someone"),
      expected: { kind: "change-unrecorded", id: "PJR-AB12", file: TICKET },
      detail: "owner: indie -> someone without an event",
    },
    {
      name: "C: the reason of a register event",
      tamper: () => edit(LOG, "needed sooner", "asked by the owner"),
      expected: { kind: "event-rewritten", id: "PJR-AB12", file: LOG },
      detail: "reason: needed sooner -> asked by the owner",
    },
    {
      name: "D: the actor of an exec event",
      tamper: () => edit(CLAIM, '"indie"', '"someone"'),
      expected: { kind: "event-rewritten", id: "T-DOC-010", file: CLAIM },
      detail: "by: indie -> someone",
    },
    {
      name: "E: a register event is deleted",
      tamper: () => edit(LOG, LAST_EVENT, "\n"),
      expected: { kind: "event-deleted", id: "PJR-AB12", file: LOG },
      detail: `(update by ${ACTOR} at `,
    },
    {
      name: "F: an exec event is deleted",
      tamper: () => rmSync(path(CLAIM)),
      expected: { kind: "event-deleted", id: "T-DOC-010", file: CLAIM },
      detail: "event (claim by indie at 2027-01-01T00:00:00Z) was deleted",
    },
  ])("$name", async ({ tamper, expected, detail }) => {
    tamper();
    // The result is the same before and after the change is committed.
    for (const step of ["working tree", "committed"]) {
      if (step === "committed") commit("tampered");
      const { violations } = await audit();
      expect(violations, step).toContainEqual(
        expect.objectContaining({ ...expected, detail: expect.stringContaining(detail) }),
      );
      expect(new Set(violations.map(({ id }) => id))).toEqual(new Set([expected.id]));
    }
  });

  it("finds an event that was recorded and rewritten or deleted after the base", async () => {
    await operate("register", "start", "--id", "PJR-AB12", "--reason", "begin", "--by", ACTOR);
    const block = `${EVENTS}/T-DOC-010/20270101T010000Z-1a1b2c3d.json`;
    write(block, execEvent("block", "2027-01-01T01:00:00Z"));
    commit("records");
    edit(LOG, "reason: begin", "reason: another");
    rmSync(path(block));

    const { violations } = await audit();

    const commitOf = { commit: git("rev-parse", "HEAD") };
    expect(violations).toEqual([
      expect.objectContaining({ kind: "event-rewritten", id: "PJR-AB12", ...commitOf }),
      expect.objectContaining({ kind: "event-deleted", file: block, ...commitOf }),
    ]);
  });

  it("finds every event of a log that was emptied", async () => {
    edit(LOG, /\n- v: 1\n[\s\S]*$/, "\n");
    expect((await audit()).violations).toMatchObject([
      { kind: "event-deleted", id: "PJR-AB12" },
      { kind: "event-deleted", id: "PJR-AB12" },
    ]);
  });

  it("finds a ticket that was deleted", async () => {
    rmSync(path(TICKET));
    expect((await audit()).violations).toMatchObject([{ kind: "ticket-deleted", id: "PJR-AB12" }]);
  });
});

describe("exec records audit finds changes that no event records", () => {
  it("counts the changes and the ones without a complete event", async () => {
    await operate("register", "start", "--id", "PJR-AB12", "--by", ACTOR);
    edit(TICKET, "priority: high", "priority: low");

    const report = await audit();

    expect(report.register).toEqual({ changes: 2, missing: 1 });
    expect(report.violations).toMatchObject([
      { kind: "change-unrecorded", detail: "priority: high -> low without an event" },
    ]);
    expect(await specdojo("exec", "records", "audit", "--base", "v1")).toContain(
      "Register: 1 of 2 change(s) without a complete event (50.00%)",
    );
  });

  it("finds a value that a later commit put back", async () => {
    edit(TICKET, "owner: indie", "owner: someone");
    commit("edit");
    edit(TICKET, "owner: someone", "owner: indie");
    commit("put back");

    expect((await audit()).violations).toMatchObject([
      { kind: "change-unrecorded", detail: "owner: someone is not recorded by any event" },
    ]);
  });

  it("does not take a change of notation in a text for a change", async () => {
    await operate(
      ...["register", "update", "--id", "PJR-CD34", "--description", "read_only の扱い"],
      ...["--by", ACTOR],
    );
    edit(`${REGISTER}/pjr-cd34-second-item.md`, /`?read\\?_only`? ?/, "`read_only` ");
    expect((await audit()).violations).toEqual([]);
  });

  it("finds new events that lack a required field", async () => {
    await operate("register", "start", "--id", "PJR-AB12", "--by", ACTOR, "--reason", "begin");
    edit(LOG, /\n *reason: begin/, "");
    const file = `${EVENTS}/T-DOC-010/20270101T010000Z-1a1b2c3d.json`;
    write(file, execEvent("complete", "2027-01-01T01:00:00Z", ""));

    const report = await audit();

    expect(report.violations).toContainEqual(
      expect.objectContaining({ kind: "event-invalid", id: "PJR-AB12", file: LOG }),
    );
    expect(report.violations).toContainEqual(
      expect.objectContaining({ kind: "event-invalid", id: "T-DOC-010", file }),
    );
    expect(report.tasks).toEqual({ changes: 1, missing: 1 });
  });

  it("finds runs whose start, stop or completion has no event", async () => {
    const at = (hour: string): string => `2027-01-02T${hour}:00:00Z`;
    for (const task of ["T-NONE-010", "T-DONE-010", "T-STOP-010", "T-GOOD-010"])
      writeRun(
        task,
        "20270102T010000Z",
        task === "T-STOP-010" ? "blocked" : "succeeded",
        at("01"),
        at("02"),
      );
    for (const task of ["T-DONE-010", "T-STOP-010", "T-GOOD-010"])
      write(
        `${EVENTS}/${task}/20270102T010000Z-0a0b.json`,
        execEvent("claim", at("01"), "a", task),
      );
    write(
      `${EVENTS}/T-GOOD-010/20270102T020000Z-0a0c.json`,
      execEvent("complete", at("02"), "a", "T-GOOD-010"),
    );

    const report = await audit();

    const missing = (id: string, what: string): object => ({
      kind: "run-event-missing",
      id,
      file: `${RUNS}/${id}/20270102T010000Z/result.md`,
      detail: `the run has records, but the task has no event for its ${what}`,
    });
    expect(report.violations).toHaveLength(4);
    expect(report.violations).toEqual(
      expect.arrayContaining([
        missing("T-NONE-010", "start (claim)"),
        missing("T-NONE-010", "completion (complete)"),
        missing("T-DONE-010", "completion (complete)"),
        missing("T-STOP-010", "stop (block)"),
      ]),
    );
    expect(report.tasks).toEqual({ changes: 8, missing: 4 });
  });

  it("says that a task change without a run is not covered", async () => {
    const text = await specdojo("exec", "records", "audit", "--base", "v1");
    expect(text).toContain("Violations: 0");
    expect(text).toMatch(/Not covered: A task change made without a run .* is not found\./);
  });
});

describe("exec records audit accepts what the CLI does", () => {
  it("accepts add, update, start, close and reopen", async () => {
    const by = ["--by", ACTOR];
    await operate("register", "add", "--type", "note", "--id", "PJR-EF56", "--title", "New", ...by);
    await operate("register", "update", "--id", "PJR-AB12", "--owner", "someone", ...by);
    commit("update");
    await operate("register", "start", "--id", "PJR-CD34", ...by);
    await operate("register", "defer", "--id", "PJR-CD34", "--conclusion", "later", ...by);
    commit("defer");
    await operate("register", "reopen", "--id", "PJR-CD34", ...by);
    write(TICKET, read(TICKET).replaceAll("_TODO_", "done"));
    await operate(
      ...["register", "close", "--id", "PJR-AB12", "--conclusion", "finished"],
      ...["--complete-work", "--allow-owner-mismatch", ...by],
    );
    await operate("register", "reopen", "--id", "PJR-AB12", ...by);

    const report = await audit();

    expect(report.violations).toEqual([]);
    expect(report.register.missing).toBe(0);
    expect(report.register.changes).toBeGreaterThan(8);
  });

  it("accepts a new ID and a new topic, with the references in other tickets", async () => {
    const second = `${REGISTER}/pjr-cd34-second-item.md`;
    expect(read(second)).toContain("PJR-AB12");
    await operate("register", "renumber", "--id", "PJR-AB12", "--to", "PJR-ZZ99", "--by", ACTOR);
    commit("renumber");
    await operate("register", "update", "--id", "PJR-ZZ99", "--topic", "renamed", "--by", ACTOR);
    expect(read(second)).toContain("PJR-ZZ99");

    expect((await audit()).violations).toEqual([]);

    // The item is still followed under its new ID.
    edit(`${REGISTER}/pjr-zz99-renamed.md`, "priority: high", "priority: low");
    expect((await audit()).violations).toMatchObject([
      { kind: "change-unrecorded", id: "PJR-ZZ99" },
    ]);
  });

  it("accepts the migration of exec events and run records", async () => {
    const old = `${EVENTS}/20270101T000000Z_indie_T-DOC-020_claim_0a0b0c0d.json`;
    const name = "T-DOC-020-20270101T000000Z-0a0b0c0d";
    const event = JSON.parse(
      execEvent("claim", "2027-01-01T00:00:00Z", "indie", "T-DOC-020"),
    ) as object;
    write(old, JSON.stringify({ ...event, msg: `runs/schedule/T-DOC-020/${name}/result.md` }));
    writeRun("T-DOC-020", name, "running", "2027-01-01T00:00:00Z", "2027-01-01T01:00:00Z");
    commit("old records");
    git("tag", "v2");

    await operate("exec", "move-events");
    renameSync(
      path(`${RUNS}/T-DOC-020/${name}`),
      path(`${RUNS}/T-DOC-020/20270101T000000Z-0a0b0c0d`),
    );
    const moved = `${EVENTS}/T-DOC-020/20270101T000000Z-0a0b0c0d.json`;
    edit(moved, name, "20270101T000000Z-0a0b0c0d");
    commit("migrate");

    expect((await audit("v2")).violations).toEqual([]);
    expect((await audit("v1")).violations).toEqual([]);

    edit(moved, '"indie"', '"someone"');
    expect((await audit("v2")).violations).toMatchObject([
      { kind: "event-rewritten", file: moved },
    ]);
  });

  it("accepts the events of two branches put in one line by the sync", async () => {
    const by = ["--by", ACTOR];
    await operate("register", "update", "--id", "PJR-AB12", "--owner", "someone", ...by);
    commit("ours");
    const ours = read(LOG);
    const ticket = read(TICKET);
    git("switch", "-q", "-c", "other", "v1");
    await operate("register", "start", "--id", "PJR-AB12", ...by);
    commit("theirs");
    const union = unionRegisterEventLogs(ours, read(LOG), LOG);
    if (!union.ok) throw new Error(union.reason);
    git("switch", "-q", DEVELOP);
    git("merge", "-q", "--no-commit", "-s", "ours", "other");
    write(LOG, union.content);
    write(TICKET, ticket.replace("item_status: open", "item_status: in-progress"));
    commit("merge");

    expect((await audit()).violations).toEqual([]);
  });

  it("accepts register branch-merge", async () => {
    const config = JSON.parse(read(".specdojo/specdojo.config.json")) as {
      projects: Record<string, object>;
    };
    config.projects[PROJECT] = { ...config.projects[PROJECT], sync: { enabled: true } };
    write(".specdojo/specdojo.config.json", JSON.stringify(config));
    commit("enable sync");
    const remote = `${root}-remote.git`;
    try {
      git("init", "-q", "--bare", remote);
      git("remote", "add", "origin", remote);
      git("switch", "-q", "-c", "project/sample/sync/register");
      await operate("register", "start", "--id", "PJR-AB12", "--by", ACTOR);
      commit("bookkeeping");
      git("switch", "-q", DEVELOP);
      git("branch", "project/sample/sync/exec-events");
      write("product.txt", "work\n");
      commit("work");
      git("push", "-q", "origin", "--all");

      await operate("register", "branch-merge");

      expect(read(TICKET)).toContain("item_status: in-progress");
      expect((await audit()).violations).toEqual([]);
    } finally {
      rmSync(remote, { recursive: true, force: true });
    }
  });
});

describe("exec records audit as a command", () => {
  it("reads only and reports what it compared", async () => {
    edit(TICKET, "owner: indie", "owner: someone");
    const before = [git("status", "--porcelain"), git("rev-parse", "HEAD"), read(TICKET)];
    const files = readdirSync(root, { recursive: true }).sort();

    const report = await audit();

    expect([git("status", "--porcelain"), git("rev-parse", "HEAD"), read(TICKET)]).toEqual(before);
    expect(readdirSync(root, { recursive: true }).sort()).toEqual(files);
    expect(report).toMatchObject({
      project: PROJECT,
      base: { ref: "v1", commit: git("rev-parse", "v1") },
      base_files: { register: 4, exec_events: 1 },
    });
  });

  it("stops with 1 when the base does not exist", async () => {
    const text = await specdojo("exec", "records", "audit", "--base", "v9");
    expect(process.exitCode).toBe(1);
    expect(text).toMatch(/^blocked: .*v9/);
  });
});
