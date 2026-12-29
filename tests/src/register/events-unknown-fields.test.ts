import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  appendRegisterEvent,
  readRegisterEventsFromContent,
  serializeRegisterEvents,
  validateRegisterEventDocs,
  validateRegisterEventLog,
  validateRegisterEventShape,
  type RegisterEventV1,
  type StoredRegisterEventV1,
} from "../../../src/register/events.js";
import {
  rebuildRegisterTicketFromEvents,
  unionRegisterEventLogs,
} from "../../../src/register/event-merge.js";
import { readSpecdojoFields } from "../../../src/register/item.js";
import {
  collectRegisterHistoryEvents,
  formatRegisterHistoryEvents,
} from "../../../src/register/history.js";
import { registerChangeKindOfEvent } from "../../../src/register/changes.js";
import { load } from "../../../src/shared/yaml.js";

const unknown = { field: "future_option", from: "old", to: '["new", "値"]' };
const status = { field: "status", from: "", to: "open" } as const;
const ticketFilename = "pjr-0abc-sample.md";
const ticket = `---
specdojo:
  id: prj-0001:pjr-0abc-sample
  type: project
  status: draft
  item_type: todo
  item_status: open
  priority: medium
  registered_at: "2026-12-28T01:00:00Z"
---

# PJR-0ABC Sample
`;

function event(index: number, changes: StoredRegisterEventV1["changes"]): StoredRegisterEventV1 {
  return {
    v: 1,
    id: `reg_${index.toString(16).padStart(32, "0")}`,
    ts: `2026-12-28T0${index}:00:00Z`,
    action: index === 1 ? "add" : "update",
    actor: "tester",
    from_status: index === 1 ? null : "open",
    to_status: "open",
    reason: "test",
    changes,
    ...(index > 1 ? { previous_event_id: event(1, []).id } : {}),
  };
}

const roots: string[] = [];

function fixture(): { root: string; path: string } {
  const root = mkdtempSync(join(tmpdir(), "register-unknown-"));
  roots.push(root);
  mkdirSync(join(root, "register/events"), { recursive: true });
  return { root, path: join(root, "register/events/pjr-0abc.yaml") };
}

afterEach(() => {
  vi.restoreAllMocks();
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe("unknown register event fields", () => {
  it("rebuilds unknown fields using the merge target ticket's actual types", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const add = event(1, [status]);
    const update = event(2, [
      { field: "read_only", from: "-", to: "true" },
      { field: "future_option", from: "-", to: "[1, 2]" },
      { field: "absent_field", from: "-", to: "true" },
    ]);
    const union = unionRegisterEventLogs(
      serializeRegisterEvents([add, update]),
      serializeRegisterEvents([add]),
      fixture().path,
    );
    expect(union.ok).toBe(true);
    if (!union.ok) return;
    const ours = ticket.replace(
      "  priority: medium",
      "  read_only: true\n  future_option: [1, 2]\n  priority: medium",
    );
    const rebuilt = rebuildRegisterTicketFromEvents(ticket, union.events, union.oursOnlyIds, ours);
    expect(readSpecdojoFields(rebuilt.content)).toMatchObject({
      read_only: true,
      future_option: [1, 2],
    });
    expect(rebuilt.appliedFields).toEqual(["future_option", "read_only"]);
    expect(readSpecdojoFields(rebuilt.content)).not.toHaveProperty("absent_field");
    const later = event(3, [{ field: "read_only", from: "false", to: "false" }]);
    const branchTicket = ticket.replace(
      "  priority: medium",
      "  read_only: false\n  priority: medium",
    );
    const withLater = rebuildRegisterTicketFromEvents(
      branchTicket,
      [...union.events, later],
      union.oursOnlyIds,
      ours,
    );
    expect(readSpecdojoFields(withLater.content).read_only).toBe(false);
  });

  it("removes an unknown field that the merge target removed last", () => {
    const set = event(1, [status, { field: "future_option", from: "-", to: "true" }]);
    const remove = event(2, [{ field: "future_option", from: "true", to: "-" }]);
    const oursOnly = new Set([remove.id]);
    const branchTicket = ticket.replace(
      "  priority: medium",
      "  future_option: true\n  priority: medium",
    );
    const removed = rebuildRegisterTicketFromEvents(branchTicket, [set, remove], oursOnly, ticket);
    expect(readSpecdojoFields(removed.content)).toEqual(readSpecdojoFields(ticket));
    expect(removed.content).toContain("# PJR-0ABC Sample");
    expect(removed.appliedFields).toEqual(["future_option"]);

    // Nothing to remove on the branch.
    expect(rebuildRegisterTicketFromEvents(ticket, [set, remove], oursOnly, ticket)).toEqual({
      content: ticket,
      appliedFields: [],
    });
  });

  it("keeps an unknown field that the merge target did not remove last", () => {
    const set = event(1, [status, { field: "future_option", from: "-", to: "true" }]);
    const remove = event(2, [{ field: "future_option", from: "true", to: "-" }]);
    const oursOnly = new Set([remove.id]);
    const branchTicket = ticket.replace(
      "  priority: medium",
      "  future_option: true\n  priority: medium",
    );
    const kept = { content: branchTicket, appliedFields: [] };
    // The branch changed it afterwards.
    const later = event(3, [{ field: "future_option", from: "true", to: "true" }]);
    expect(
      rebuildRegisterTicketFromEvents(branchTicket, [set, remove, later], oursOnly, ticket),
    ).toEqual(kept);
    // The ticket of the merge target is not known, or the event sets a value.
    expect(rebuildRegisterTicketFromEvents(branchTicket, [set, remove], oursOnly)).toEqual(kept);
    const change = event(2, [{ field: "future_option", from: "true", to: "other" }]);
    expect(rebuildRegisterTicketFromEvents(branchTicket, [set, change], oursOnly, ticket)).toEqual(
      kept,
    );
  });

  it("filters unknown fields and warns once per file and field across repeated reads", () => {
    const warn = vi.spyOn(console, "error").mockImplementation(() => {});
    const { path } = fixture();
    const content = serializeRegisterEvents([event(1, [status, unknown]), event(2, [unknown])]);
    const read = readRegisterEventsFromContent(content, path);
    expect(read.map((entry) => entry.changes)).toEqual([[status], []]);
    readRegisterEventsFromContent(content, path);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining(path));
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('"future_option"'));

    readRegisterEventsFromContent(content, join(fixture().root, "other.yaml"));
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it("keeps known fields without warnings", () => {
    const warn = vi.spyOn(console, "error").mockImplementation(() => {});
    const first = event(1, [status, { field: "section", from: "", to: "text" }]);
    expect(readRegisterEventsFromContent(serializeRegisterEvents([first]), fixture().path)).toEqual(
      [first],
    );
    expect(warn).not.toHaveBeenCalled();
  });

  it("omits unknown values from text and JSON history and counts only the known changes", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { root, path } = fixture();
    writeFileSync(
      path,
      serializeRegisterEvents([event(1, [status, unknown]), event(2, [unknown])]),
    );
    const history = collectRegisterHistoryEvents({ repoRoot: root, registerPathspec: "register" });
    expect(history.map((entry) => entry.changes)).toEqual([[status], []]);
    expect(formatRegisterHistoryEvents(history)).not.toContain("future_option");
    expect(JSON.stringify(history)).not.toContain("future_option");
    expect(JSON.stringify(history)).not.toContain("値");
    const events = readRegisterEventsFromContent(
      serializeRegisterEvents([event(1, [status, unknown]), event(2, [unknown])]),
      path,
    );
    expect(events.map(registerChangeKindOfEvent)).toEqual(["new", undefined]);
  });

  it("preserves every stored value when appending a known event or retrying the same ID", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { path } = fixture();
    const first = event(1, [unknown, status]);
    const content = serializeRegisterEvents([first]);
    const next = event(2, [{ field: "owner", from: "DEV", to: "PM" }]) as RegisterEventV1;
    const appended = appendRegisterEvent(content, next, path);
    expect(load(appended)).toEqual([first, next]);
    expect(appendRegisterEvent(appended, next, path)).toBe(appended);
  });

  it("preserves and returns unknown fields on both sides of a merge", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const warn = vi.mocked(console.error);
    const { path } = fixture();
    const first = event(1, [status, unknown]);
    const ours = event(2, [unknown]);
    const theirs = event(3, [{ ...unknown, to: "later" }]);
    const union = unionRegisterEventLogs(
      serializeRegisterEvents([first, ours]),
      serializeRegisterEvents([first, theirs]),
      path,
    );
    expect(union.ok).toBe(true);
    if (!union.ok) return;
    expect(load(union.content)).toEqual([first, ours, { ...theirs, previous_event_id: ours.id }]);
    expect(union.events.map((entry) => entry.changes)).toEqual([
      [status, unknown],
      [unknown],
      [{ ...unknown, to: "later" }],
    ]);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("validates a mixed log without duplicate warnings in document validation", () => {
    const warn = vi.spyOn(console, "error").mockImplementation(() => {});
    const { root, path } = fixture();
    writeFileSync(join(root, "register", ticketFilename), ticket);
    writeFileSync(
      path,
      serializeRegisterEvents([event(1, [status, unknown]), event(2, [unknown])]),
    );
    expect(validateRegisterEventDocs(join(root, "register"), "UTC")).toEqual([]);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["non-object", null],
    ["version", { ...event(1, [unknown]), v: 2 }],
    ["action", { ...event(1, [unknown]), action: "future_action" }],
    ["timestamp", { ...event(1, [unknown]), ts: "yesterday" }],
    ["status", { ...event(1, [unknown]), to_status: "future_status" }],
    ["empty changes", event(1, [])],
    ["non-object change", event(1, [null as unknown as typeof unknown])],
    ["non-string field", event(1, [{ ...unknown, field: 1 } as unknown as typeof unknown])],
    ["empty field", event(1, [{ ...unknown, field: "" }])],
    ["non-string from", event(1, [{ ...unknown, from: false } as unknown as typeof unknown])],
    ["non-string to", event(1, [{ ...unknown, to: [] } as unknown as typeof unknown])],
  ])("still rejects malformed %s", (_name, value) => {
    expect(() => readRegisterEventsFromContent(JSON.stringify([value]), fixture().path)).toThrow();
  });

  it.each([
    ["timestamp precedes", { ts: "2026-12-28T00:00:00Z" }],
    ["does not reference previous", { previous_event_id: event(3, []).id }],
    ["starts at waiting", { from_status: "waiting" }],
    ["without a status change entry", { to_status: "in-progress" }],
  ])("still reports log errors: %s", (message, fields) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const content = serializeRegisterEvents([
      event(1, [status, unknown]),
      { ...event(2, [unknown]), ...fields },
    ]);
    expect(
      validateRegisterEventLog(ticket, content, ticketFilename, fixture().path, "UTC").join("; "),
    ).toContain(message);
  });

  it("rejects unknown fields in new writes, even when the ID already exists", () => {
    const { path } = fixture();
    const first = event(1, [status, unknown]);
    expect(validateRegisterEventShape(first, path).join("; ")).toContain("field is invalid");
    expect(() => appendRegisterEvent(undefined, first as RegisterEventV1, path)).toThrow(
      "field is invalid",
    );
    expect(() =>
      appendRegisterEvent(serializeRegisterEvents([first]), first as RegisterEventV1, path),
    ).toThrow("field is invalid");
  });
});
