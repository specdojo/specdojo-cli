import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ManagedProject } from "../../../src/coordinator/collect.js";
import {
  computeRegisterChanges,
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
import type { RegisterEventV1 } from "../../../src/register/events.js";
import { gitEnvironment } from "../../../src/shared/git.js";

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
