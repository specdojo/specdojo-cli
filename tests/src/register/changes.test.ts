import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ManagedProject } from "../../../src/coordinator/collect.js";
import {
  computeRegisterChanges,
  readRegisterChangesProject,
  registerChangeKindOfEvent,
  type RegisterChangesItem,
  type RegisterChangesProjectRead,
} from "../../../src/register/changes.js";
import { runRegisterChanges } from "../../../src/register/changes-command.js";
import {
  ackRegisterEventIds,
  readRegisterChangesCursor,
  registerChangesCursorPath,
  type RegisterChangesCursor,
} from "../../../src/register/changes-cursor.js";
import { serializeRegisterEvents, type RegisterEventV1 } from "../../../src/register/events.js";
import { gitEnvironment } from "../../../src/shared/git.js";
import { loadConfig } from "../../../src/shared/specdojo-config.js";

// PJR-R9MT: 監視の部品が数える変化（新規・遷移・受信箱）と数えないもの、カーソルの扱い。

const PROJECT: ManagedProject = {
  label: "prj-0001",
  kind: "local",
  projectId: "prj-0001",
  repository: "hub",
  repositoryKey: "/repos/hub",
  repoRoot: "/repos/hub",
};

let sequence = 0;

function event(
  action: RegisterEventV1["action"],
  fields: Partial<RegisterEventV1> = {},
): RegisterEventV1 {
  sequence += 1;
  return {
    v: 1,
    id: `reg_${sequence.toString(16).padStart(32, "0")}`,
    ts: "2026-12-14T00:00:00Z",
    action,
    actor: "DEV",
    from_status: action === "add" ? null : "open",
    to_status: "open",
    reason: "",
    changes: [],
    ...fields,
  };
}

function item(
  id: string,
  events: RegisterEventV1[],
  fields: Partial<RegisterChangesItem> = {},
): RegisterChangesItem {
  return { id, title: `${id} の題`, status: "open", events, inboxOrigins: undefined, ...fields };
}

function readOf(
  commit: string,
  items: RegisterChangesItem[],
): RegisterChangesProjectRead & { calls: () => number } {
  let calls = 0;
  return {
    refs: [{ ref: "refs/heads/main", commit }],
    items: () => {
      calls += 1;
      return items;
    },
    calls: () => calls,
  };
}

function compute(cursor: RegisterChangesCursor | null, read: RegisterChangesProjectRead) {
  return computeRegisterChanges({
    projectId: "prj-0001",
    projects: [PROJECT],
    cursor,
    read: () => read,
    now: new Date("2026-12-14T12:00:00Z"),
  });
}

describe("computeRegisterChanges (PJR-R9MT)", () => {
  const add = event("add");
  const base = [item("PJR-AAA1", [add])];

  it("remembers the current position on the first run without a cursor and counts nothing", () => {
    const { result, cursor } = compute(null, readOf("c1", base));
    expect(result.initialized).toBe(true);
    expect(result.counts).toEqual({ total: 0, new: 0, transition: 0, inbox: 0 });
    expect(result.projects[0]).toMatchObject({ status: "initialized" });
    expect(cursor.projects).toEqual([
      {
        label: "prj-0001",
        project_id: "prj-0001",
        repository: "hub",
        repository_key: "/repos/hub",
        refs: [{ ref: "refs/heads/main", commit: "c1" }],
        items: { "PJR-AAA1": 1 },
        inbox: [],
      },
    ]);
  });

  it("counts a new item, a transition and a newly listed inbox item", () => {
    const first = compute(null, readOf("c1", base)).cursor;
    const close = event("close", { from_status: "open", to_status: "done" });
    const inbound = event("add", { origin_project: "prj-0009" });
    const { result, cursor } = compute(
      first,
      readOf("c2", [
        item("PJR-AAA1", [add, close], { status: "done" }),
        item("PJR-NEW1", [event("add")]),
        item("PJR-NB01", [inbound], { inboxOrigins: ["prj-0009"] }),
      ]),
    );
    expect(result.initialized).toBe(false);
    expect(result.counts).toEqual({ total: 4, new: 2, transition: 1, inbox: 1 });
    expect(result.changes.map((change) => [change.ref, change.kind])).toEqual([
      ["prj-0001:PJR-AAA1", "transition"],
      ["prj-0001:PJR-NEW1", "new"],
      ["prj-0001:PJR-NB01", "new"],
      ["prj-0001:PJR-NB01", "inbox"],
    ]);
    expect(result.changes[0].event).toMatchObject({
      action: "close",
      from_status: "open",
      to_status: "done",
    });
    expect(result.changes[3]).toMatchObject({ event: null, origins: ["prj-0009"] });
    expect(cursor.projects[0].items).toEqual({ "PJR-AAA1": 2, "PJR-NEW1": 1, "PJR-NB01": 1 });
    expect(cursor.projects[0].inbox).toEqual(["PJR-NB01"]);

    // 受信箱に載ったままの項目は、次の読みでは数えない。
    const again = compute(
      cursor,
      readOf("c3", [
        item("PJR-AAA1", [add, close], { status: "done" }),
        item("PJR-NEW1", [event("add")]),
        item("PJR-NB01", [inbound], { inboxOrigins: ["prj-0009"] }),
      ]),
    );
    expect(again.result.counts.total).toBe(0);
  });

  it("does not count an update that only rewrites fields, nor triage", () => {
    const first = compute(null, readOf("c1", base)).cursor;
    const { result } = compute(
      first,
      readOf("c2", [
        item("PJR-AAA1", [
          add,
          event("update", { from_status: "open", to_status: "open" }),
          event("triage"),
        ]),
      ]),
    );
    expect(result.counts.total).toBe(0);
    expect(result.projects[0]).toMatchObject({ status: "read" });
    expect(registerChangeKindOfEvent(event("update", { to_status: "in-progress" }))).toBe(
      "transition",
    );
    expect(registerChangeKindOfEvent(event("renumber"))).toBeUndefined();
  });

  it("does not read events when every ref commit equals the cursor", () => {
    const first = compute(null, readOf("c1", base)).cursor;
    const read = readOf("c1", base);
    const { result, cursor } = compute(first, read);
    expect(read.calls()).toBe(0);
    expect(result.projects[0]).toMatchObject({ status: "unchanged" });
    expect(cursor.projects[0].items).toEqual({ "PJR-AAA1": 1 });
  });

  it("reports an unreadable project and keeps its cursor position", () => {
    const first = compute(null, readOf("c1", base)).cursor;
    const { result, cursor } = compute(first, { unreadable: "none of refs/heads/main exists" });
    expect(result.projects[0]).toMatchObject({
      status: "unreadable",
      reason: "none of refs/heads/main exists",
    });
    expect(cursor.projects).toEqual(first.projects);

    const broken = compute(first, {
      refs: [{ ref: "refs/heads/main", commit: "c2" }],
      items: () => {
        throw new Error("invalid register event YAML");
      },
    });
    expect(broken.result.projects[0]).toMatchObject({
      status: "unreadable",
      reason: "invalid register event YAML",
    });
    expect(broken.cursor.projects).toEqual(first.projects);
  });

  it("skips own events marked as read and drops them from the cursor once counted", () => {
    const first = compute(null, readOf("c1", base)).cursor;
    const own = event("add", { origin_project: "prj-0000" });
    const other = event("close", { to_status: "done" });
    const { result, cursor, consumedAckIds } = compute(
      { ...first, acked_event_ids: [own.id, "reg_ffffffffffffffffffffffffffffffff"] },
      readOf("c2", [
        item("PJR-AAA1", [add, other], { status: "done" }),
        item("PJR-OWN1", [own], { inboxOrigins: ["prj-0000"] }),
      ]),
    );
    expect(result.changes.map((change) => [change.id, change.kind])).toEqual([
      ["PJR-AAA1", "transition"],
    ]);
    expect(consumedAckIds).toEqual([own.id]);
    expect(cursor.acked_event_ids).toEqual(["reg_ffffffffffffffffffffffffffffffff"]);
  });
});

// PJR-WWVV: カーソルの commit から変わった項目だけを読んでも、全部を読んだ結果と同じになる。
describe("reading only the register files changed since the cursor (PJR-WWVV)", () => {
  const MAIN = "main";
  const SYNC = "project/prj-0001/register";
  const REMOTE = `refs/remotes/origin/${SYNC}`;
  const REGISTER = "docs/prj-0001/project-register";
  let parent: string | undefined;

  afterEach(() => {
    if (parent) rmSync(parent, { recursive: true, force: true });
    parent = undefined;
  });

  function git(repo: string, ...args: string[]): string {
    const run = spawnSync("git", args, { cwd: repo, encoding: "utf8", env: gitEnvironment() });
    if (run.status !== 0) throw new Error(run.stderr);
    return run.stdout.trim();
  }

  function write(
    repo: string,
    id: string,
    events: RegisterEventV1[],
    fields: { title?: string; status?: string; derivedFrom?: string } = {},
  ): void {
    mkdirSync(join(repo, REGISTER, "events"), { recursive: true });
    writeFileSync(
      join(repo, REGISTER, `${id.toLowerCase()}-topic.md`),
      [
        "---",
        "specdojo:",
        "  item_type: todo",
        `  item_status: ${fields.status ?? "open"}`,
        ...(fields.derivedFrom ? ["  derived_from:", `    - ${fields.derivedFrom}`] : []),
        "---",
        "",
        `# ${id} ${fields.title ?? "題"}`,
        "",
      ].join("\n"),
    );
    writeFileSync(
      join(repo, REGISTER, "events", `${id.toLowerCase()}.yaml`),
      serializeRegisterEvents(events),
    );
  }

  function recorded(
    action: RegisterEventV1["action"],
    fields: Partial<RegisterEventV1> = {},
  ): RegisterEventV1 {
    return event(action, {
      reason: "test",
      changes: [{ field: "status", from: "", to: "open" }],
      ...fields,
    });
  }

  function commit(repo: string, branch: string, change: () => void): void {
    git(repo, "checkout", "-q", branch);
    change();
    git(repo, "add", ".");
    git(repo, "commit", "-qm", "test: change");
  }

  const logs = {
    AAA1: [recorded("add")],
    AAA2: [recorded("add")],
    AAA3: [recorded("add")],
    NB01: [recorded("add", { origin_project: "prj-0009" })],
    NB02: [recorded("add", { origin_project: "prj-0009" })],
  };

  /** 統合ブランチ・同期のブランチ・そのリモート追跡の 3 つの ref が、同じ commit を指す登録簿。 */
  function repository(): string {
    parent = mkdtempSync(join(tmpdir(), "specdojo-register-diff-"));
    const repo = join(parent, "hub");
    mkdirSync(join(repo, ".specdojo"), { recursive: true });
    writeFileSync(
      join(repo, ".specdojo/specdojo.config.json"),
      JSON.stringify({
        version: 1,
        current_project: "prj-0001",
        projects: {
          "prj-0001": {
            base_path: "docs/prj-0001",
            integration_branch: MAIN,
            project_register_path: "project-register",
            register_sync: { enabled: true, remote: "origin" },
          },
        },
      }),
    );
    git(repo, "init", "-b", MAIN);
    git(repo, "config", "user.name", "SpecDojo Test");
    git(repo, "config", "user.email", "test@specdojo.invalid");
    for (const [id, events] of Object.entries(logs)) write(repo, `PJR-${id}`, events);
    git(repo, "add", ".");
    git(repo, "commit", "-qm", "test: initial repository");
    git(repo, "branch", SYNC);
    git(repo, "update-ref", REMOTE, MAIN);
    return repo;
  }

  function reader(repo: string) {
    const { config } = loadConfig(repo);
    const project = { ...PROJECT, repoRoot: repo, repositoryKey: repo };
    const read = () => {
      const value = readRegisterChangesProject(repo, config!, project);
      if ("unreadable" in value) throw new Error(value.unreadable);
      return value;
    };
    const run = (cursor: RegisterChangesCursor | null, mode: "diff" | "full") =>
      computeRegisterChanges({
        projectId: "prj-0001",
        projects: [project],
        cursor,
        now: new Date("2026-12-14T12:00:00Z"),
        read: () => {
          const value = read();
          return mode === "diff" ? value : { refs: value.refs, items: () => value.items() };
        },
      });
    /** 差分で読み、全部を読んだ結果（カーソルのファイルの並びも含む）と一致することを確かめる。 */
    const both = (cursor: RegisterChangesCursor | null) => {
      const diff = run(cursor, "diff");
      expect(JSON.stringify(diff)).toBe(JSON.stringify(run(cursor, "full")));
      return diff;
    };
    const unread = (cursor: RegisterChangesCursor): string[] =>
      read()
        .items(cursor.projects[0])
        .filter((entry) => "unchanged" in entry)
        .map((entry) => entry.id);
    return { both, unread };
  }

  it("matches the full read for refs that advance differently, and skips unchanged items", () => {
    const repo = repository();
    const { both, unread } = reader(repo);
    const first = both(null).cursor;
    expect(first.projects[0].refs.map((entry) => entry.ref)).toEqual([
      `refs/heads/${MAIN}`,
      `refs/heads/${SYNC}`,
      REMOTE,
    ]);
    expect(first.projects[0].inbox).toEqual(["PJR-NB01", "PJR-NB02"]);

    const close = recorded("close", { to_status: "done" });
    const own = recorded("add", { origin_project: "prj-0009" });
    commit(repo, SYNC, () => {
      write(repo, "PJR-AAA1", [...logs.AAA1, close], { status: "done" });
      write(repo, "PJR-NEW1", [recorded("add")]);
      write(repo, "PJR-NB01", [...logs.NB01, recorded("triage")]);
    });
    git(repo, "update-ref", REMOTE, SYNC);
    commit(repo, SYNC, () => {
      write(repo, "PJR-NB03", [recorded("add", { origin_project: "prj-0009" })]);
      write(repo, "PJR-ME01", [own]);
    });
    // 統合ブランチでは、起票元だけを変える（event は増えない）。
    commit(repo, MAIN, () =>
      write(repo, "PJR-AAA2", logs.AAA2, { derivedFrom: "prj-0009:PJR-ZZZ1" }),
    );

    const second = both({ ...first, acked_event_ids: [own.id] });
    expect(second.result.changes.map((change) => [change.id, change.kind])).toEqual([
      ["PJR-AAA1", "transition"],
      ["PJR-AAA2", "inbox"],
      ["PJR-NB03", "new"],
      ["PJR-NB03", "inbox"],
      ["PJR-NEW1", "new"],
    ]);
    expect(second.consumedAckIds).toEqual([own.id]);
    expect(second.cursor.projects[0].inbox).toEqual([
      "PJR-AAA2",
      "PJR-ME01",
      "PJR-NB02",
      "PJR-NB03",
    ]);
    expect(unread(first)).toEqual(["PJR-AAA3", "PJR-NB02"]);

    // 同期のブランチを統合ブランチへ取り込み、項目を 1 つ消す。
    git(repo, "checkout", "-q", MAIN);
    git(repo, "merge", "-q", "--no-edit", SYNC);
    git(repo, "branch", "-f", SYNC, MAIN);
    git(repo, "update-ref", REMOTE, MAIN);
    commit(repo, MAIN, () => {
      rmSync(join(repo, REGISTER, "pjr-aaa3-topic.md"));
      write(repo, "PJR-NB02", [...logs.NB02, recorded("start", { to_status: "in-progress" })], {
        status: "in-progress",
      });
    });
    git(repo, "branch", "-f", SYNC, MAIN);
    git(repo, "update-ref", REMOTE, MAIN);
    const third = both(second.cursor);
    expect(third.result.changes.map((change) => [change.id, change.kind])).toEqual([
      ["PJR-NB02", "transition"],
    ]);
    expect(Object.keys(third.cursor.projects[0].items)).not.toContain("PJR-AAA3");
    expect(both(third.cursor).result.projects[0].status).toBe("unchanged");
  });

  it("reads everything when the cursor commit is gone or the history does not connect", () => {
    const repo = repository();
    const { both, unread } = reader(repo);
    const first = both(null).cursor;
    commit(repo, MAIN, () => write(repo, "PJR-NEW1", [recorded("add")]));
    expect(unread(first)).toHaveLength(5);

    const gone = structuredClone(first);
    gone.projects[0].refs[0].commit = "0123456789012345678901234567890123456789";
    expect(unread(gone)).toEqual([]);
    expect(both(gone).result.counts).toMatchObject({ total: 1, new: 1 });
    // ref ごと無くなっていても同じ。
    gone.projects[0].refs[0].ref = "refs/heads/removed";
    expect(unread(gone)).toEqual([]);

    git(repo, "checkout", "-q", "--orphan", "rewritten");
    git(repo, "commit", "-qm", "test: rewritten history");
    git(repo, "branch", "-f", MAIN, "rewritten");
    expect(unread(first)).toEqual([]);
    expect(both(first).result.counts).toMatchObject({ total: 1, new: 1 });
  });

  it("reports a broken event file the same way as the full read", () => {
    const repo = repository();
    const { both } = reader(repo);
    const first = both(null).cursor;
    commit(repo, MAIN, () =>
      writeFileSync(join(repo, REGISTER, "events/pjr-aaa1.yaml"), "not: an array\n"),
    );
    const { result, cursor } = both(first);
    expect(result.projects[0].status).toBe("unreadable");
    expect(result.projects[0].reason).toContain("register event file must be an array");
    expect(cursor.projects).toEqual(first.projects);
  });
});

describe("register changes cursor and --no-ack (PJR-R9MT)", () => {
  const originalCwd = process.cwd();
  let parent: string | undefined;

  afterEach(() => {
    process.chdir(originalCwd);
    if (parent) rmSync(parent, { recursive: true, force: true });
    parent = undefined;
    vi.restoreAllMocks();
  });

  function git(cwd: string, ...args: string[]): void {
    const result = spawnSync("git", args, { cwd, encoding: "utf8", env: gitEnvironment() });
    if (result.status !== 0) throw new Error(result.stderr);
  }

  function repository(): string {
    parent = mkdtempSync(join(tmpdir(), "specdojo-register-changes-"));
    const repo = join(parent, "hub");
    mkdirSync(join(repo, ".specdojo"), { recursive: true });
    writeFileSync(
      join(repo, ".specdojo/specdojo.config.json"),
      JSON.stringify({
        version: 1,
        current_project: "prj-0001",
        projects: {
          "prj-0001": {
            base_path: "docs/prj-0001",
            integration_branch: "main",
            project_register_path: "project-register",
          },
        },
      }),
    );
    git(repo, "init", "-b", "main");
    git(repo, "config", "user.name", "SpecDojo Test");
    git(repo, "config", "user.email", "test@specdojo.invalid");
    git(repo, "add", ".");
    git(repo, "commit", "-m", "test: initial repository");
    return repo;
  }

  it("keeps the cursor in the Git common directory and writes it only without --no-ack", () => {
    const repo = repository();
    process.chdir(repo);
    vi.spyOn(process.stdout, "write").mockReturnValue(true);
    const path = registerChangesCursorPath(repo, "prj-0001");
    expect(path).toBe(join(repo, ".git/specdojo/register-changes/prj-0001.json"));

    expect(runRegisterChanges({ project: "prj-0001", format: "json", ack: false })).toBe(0);
    expect(existsSync(path)).toBe(false);

    expect(runRegisterChanges({ project: "prj-0001", format: "json" })).toBe(0);
    const written = readFileSync(path, "utf8");
    expect(readRegisterChangesCursor(path)?.projects[0]).toMatchObject({
      project_id: "prj-0001",
      refs: [{ ref: "refs/heads/main" }],
    });
    expect(existsSync(join(repo, ".specdojo/register-changes"))).toBe(false);

    ackRegisterEventIds(path, ["reg_00000000000000000000000000000abc"]);
    const acked = readFileSync(path, "utf8");
    expect(acked).not.toBe(written);
    expect(runRegisterChanges({ project: "prj-0001", format: "table", ack: false })).toBe(0);
    expect(readFileSync(path, "utf8")).toBe(acked);

    expect(() => runRegisterChanges({ project: "prj-0009" })).toThrow(/Unknown project: prj-0009/);
  });
});
