// Compares the register tickets and events with what Git holds since the base commit.
//
// Events are matched by event ID over the whole register, so an item that was renumbered is still
// the same item. What the CLI rewrites itself is not a difference: the link to the previous event
// and, for an event that changes no status, the status it carries over (both are set again when the
// sync merges two logs). A ticket field is explained when the events lead from its value at the
// base to its value now.
import { posix } from "node:path";
import { load } from "../shared/yaml.js";
import {
  displayIdFromRegisterEventFilename,
  isKnownRegisterEventField,
  REGISTER_EVENT_FIELDS,
  REGISTER_EVENTS_DIRNAME,
  registerEventFieldValues,
  validateStoredRegisterEventShape,
  type RegisterEventField,
  type StoredRegisterEventV1,
} from "../register/events.js";
import { CELL_NONE, displayIdFromTicketFilename } from "../register/item.js";
import type { FileVersion } from "./records-audit-history.js";
import type { AuditPart, AuditViolation } from "./records-audit-types.js";

type FieldValues = Record<RegisterEventField, string>;

type ParsedLog = {
  events: StoredRegisterEventV1[];
  /** One entry for each event (or file) that lacks what an event must have. */
  invalid: { message: string; changes: number }[];
};

type Item = { id: string; ticket?: FileVersion; log?: FileVersion };

const MAX_VALUE_LENGTH = 80;

/** Value as shown in the report: on one line and not too long. */
function auditValue(value: string): string {
  const line = value.replace(/\s+/g, " ");
  return line.length > MAX_VALUE_LENGTH ? `${line.slice(0, MAX_VALUE_LENGTH)}...` : line || '""';
}

const CONTEXT_LENGTH = 15;

/** The change of a value. Long texts that start alike are cut to the part that differs. */
export function auditChange(before: unknown, now: unknown): string {
  const [from, to] = [before, now].map((value) =>
    typeof value === "string" ? value : (JSON.stringify(value) ?? "(none)"),
  ) as [string, string];
  let same = 0;
  while (same < from.length && from[same] === to[same]) same += 1;
  const start = same - CONTEXT_LENGTH;
  return start > 0 && Math.max(from.length, to.length) > MAX_VALUE_LENGTH
    ? `...${auditValue(from.slice(start))} -> ...${auditValue(to.slice(start))}`
    : `${auditValue(from)} -> ${auditValue(to)}`;
}

function parseLog(version: FileVersion | undefined): ParsedLog {
  const parsed: ParsedLog = { events: [], invalid: [] };
  // A log with no event left is valid: what was in it is reported as deleted.
  if (!version || version.content.replace(/^\s*#.*$/gm, "").trim() === "") return parsed;
  let values: unknown;
  try {
    values = load(version.content);
  } catch (error) {
    const message = error instanceof Error ? error.message.split("\n")[0]! : String(error);
    parsed.invalid.push({ message: `not valid YAML: ${message}`, changes: 1 });
    return parsed;
  }
  if (!Array.isArray(values)) {
    parsed.invalid.push({ message: "not a list of events", changes: 1 });
    return parsed;
  }
  values.forEach((value: unknown, index) => {
    const errors = validateStoredRegisterEventShape(value, `event ${index + 1}`);
    if (errors.length === 0) {
      parsed.events.push(value as StoredRegisterEventV1);
      return;
    }
    const changes = (value as { changes?: unknown } | null)?.changes;
    parsed.invalid.push({
      message: errors.join("; "),
      changes: Array.isArray(changes) ? Math.max(changes.length, 1) : 1,
    });
  });
  return parsed;
}

/** Group the files of a register directory by display ID. */
function groupItems(files: readonly FileVersion[], registerPath: string): Map<string, Item> {
  const items = new Map<string, Item>();
  const item = (id: string): Item => {
    const existing = items.get(id) ?? { id };
    items.set(id, existing);
    return existing;
  };
  for (const file of files) {
    const identity = registerFileIdentity(file.path, registerPath);
    if (identity) item(identity.id)[identity.kind] = file;
  }
  return items;
}

/** The item and kind of a register file, or undefined for any other file. */
export function registerFileIdentity(
  path: string,
  registerPath: string,
): { id: string; kind: "ticket" | "log" } | undefined {
  const directory = posix.dirname(path);
  const name = posix.basename(path);
  if (directory === registerPath) {
    const id = displayIdFromTicketFilename(name);
    return id ? { id, kind: "ticket" } : undefined;
  }
  if (directory === `${registerPath}/${REGISTER_EVENTS_DIRNAME}`) {
    const id = displayIdFromRegisterEventFilename(name);
    return id ? { id, kind: "log" } : undefined;
  }
  return undefined;
}

/** Old and new IDs that `register renumber` and `register update --topic` recorded. */
type IdChange = { ts: string; item: string; from: string; to: string };

function idChanges(items: ReadonlyMap<string, Item>, log: (item: Item) => ParsedLog): IdChange[] {
  const changes: IdChange[] = [];
  for (const item of items.values()) {
    if (!item.log || !/field: ["']?id["']?\s*$/m.test(item.log.content)) continue;
    for (const event of log(item).events)
      for (const change of event.changes)
        if (change.field === "id" && change.from && change.to)
          changes.push({ ts: event.ts, item: item.id, from: change.from, to: change.to });
  }
  return changes.sort((a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : 0));
}

type Normalizer = (field: string, value: string) => string;

const TEXT_FIELDS: ReadonlySet<string> = new Set<RegisterEventField>([
  "title",
  "description",
  "input",
  "conclusion",
  "block_reason",
]);

/**
 * Text without the Markdown notation that formatting a ticket adds or removes after its event was
 * written: escapes, code spans, `<URL>` and spacing.
 */
function withoutNotation(value: string): string {
  let parts: unknown = [value];
  // `input` is recorded as a JSON array.
  if (value.startsWith("[")) {
    try {
      parts = JSON.parse(value);
    } catch {
      // Ordinary text that starts with a bracket.
    }
  }
  const texts = Array.isArray(parts) && parts.every((part) => typeof part === "string");
  return (texts ? (parts as string[]) : [value])
    .map((part) =>
      part
        .replace(/<(https?:\/\/[^<>\s]+)>/g, "$1")
        .replace(/\\([!-/:-@[-`{-~])/g, "$1")
        .replace(/[`\s]+/g, ""),
    )
    .join("\n");
}

/**
 * Renumbering and changing a topic also rewrite the references in other tickets, without an event
 * of their own. Read every value with the newest ID so that such a rewrite is not a change.
 */
function createNormalizer(changes: readonly IdChange[]): Normalizer {
  const rewrites = changes.map(({ from, to }) => {
    if (!/^PJR-/.test(from)) return (value: string) => value.split(from).join(to);
    const documentId = `:${from.toLowerCase()}-`;
    const reference = new RegExp(`([":])${from}(?=")`, "g");
    return (value: string) =>
      value.split(documentId).join(`:${to.toLowerCase()}-`).replace(reference, `$1${to}`);
  });
  return (field, value) => {
    // The event of a renumbering gives the old title with the old ID in front of it.
    const own = field === "title" ? value.replace(/^PJR-[0-9A-Z]+\s+/, "") : value;
    const text = own === CELL_NONE ? "" : TEXT_FIELDS.has(field) ? withoutNotation(own) : own;
    return /PJR-/i.test(text)
      ? rewrites.reduce((current, rewrite) => rewrite(current), text)
      : text;
  };
}

function hasStatusChange(event: StoredRegisterEventV1): boolean {
  return event.changes.some((change) => change.field === "status");
}

function eventDifferences(before: StoredRegisterEventV1, now: StoredRegisterEventV1): string[] {
  const ignored = new Set(["previous_event_id"]);
  if (!hasStatusChange(before) && !hasStatusChange(now) && now.from_status === now.to_status) {
    ignored.add("from_status");
    ignored.add("to_status");
  }
  const left = before as unknown as Record<string, unknown>;
  const right = now as unknown as Record<string, unknown>;
  return [...new Set([...Object.keys(left), ...Object.keys(right)])]
    .filter((key) => !ignored.has(key) && JSON.stringify(left[key]) !== JSON.stringify(right[key]))
    .map((key) => `${key}: ${auditChange(left[key], right[key])}`);
}

function chainProblem(events: readonly StoredRegisterEventV1[]): string | undefined {
  for (const [index, event] of events.entries()) {
    const previous = events[index - 1];
    if (event.previous_event_id !== previous?.id)
      return `event ${event.id} does not follow ${previous?.id ?? "the start of the log"}`;
    if (!previous) continue;
    if (event.ts < previous.ts) return `event ${event.id} is older than the event before it`;
    if (event.from_status !== previous.to_status)
      return `event ${event.id} starts at ${event.from_status ?? "null"}, expected ${previous.to_status}`;
    const status = event.changes.find((change) => change.field === "status");
    if (!status && event.from_status !== event.to_status)
      return `event ${event.id} changes the status without recording the change`;
    if (status && (status.from !== event.from_status || status.to !== event.to_status))
      return `event ${event.id} records another status than its transition`;
  }
  return undefined;
}

export function auditRegister(options: {
  /** Repository-relative register directory. */
  registerPath: string;
  timeZone: string;
  base: readonly FileVersion[];
  versions: readonly FileVersion[];
  current: readonly FileVersion[];
}): AuditPart {
  const { registerPath, timeZone } = options;
  const violations: AuditViolation[] = [];
  const count = { changes: 0, missing: 0 };

  const base = groupItems(options.base, registerPath);
  const current = groupItems(options.current, registerPath);
  const logs = new Map<FileVersion, ParsedLog>();
  const logOf = (item: Item | undefined): ParsedLog => {
    if (!item?.log) return { events: [], invalid: [] };
    const parsed = logs.get(item.log) ?? parseLog(item.log);
    logs.set(item.log, parsed);
    return parsed;
  };
  const renames = idChanges(current, logOf);
  const normalize = createNormalizer(renames);
  const valuesOf = (ticket: FileVersion | undefined): FieldValues | undefined => {
    if (!ticket) return undefined;
    try {
      return registerEventFieldValues(ticket.content, posix.basename(ticket.path), timeZone);
    } catch {
      return undefined;
    }
  };

  const unchanged = (item: Item): boolean => {
    const before = base.get(item.id);
    return (
      before !== undefined &&
      before.ticket?.path === item.ticket?.path &&
      before.ticket?.content === item.ticket?.content &&
      before.log?.content === item.log?.content
    );
  };
  const currentEvents = new Map<string, { item: Item; event: StoredRegisterEventV1 }>();
  for (const item of current.values())
    for (const event of logOf(item).events) currentEvents.set(event.id, { item, event });
  /** IDs the item had before, newest last. */
  const formerIds = new Map<string, string[]>();
  for (const { item, from } of renames)
    if (/^PJR-/.test(from)) formerIds.set(item, [...(formerIds.get(item) ?? []), from]);
  /** The current items that an old ID may name: the item itself, and items renumbered from it. */
  const successors = (id: string): Item[] =>
    [...current.values()].filter(
      (item) => item.id === id || (formerIds.get(item.id)?.includes(id) ?? false),
    );

  // --- events that Git knows must still be there, unchanged ---
  const seen = new Set<string>();
  const checkKnownLog = (version: FileVersion, id: string): void => {
    // Logs only grow, so an earlier version is normally the beginning of the current one.
    if (current.get(id)?.log?.content.startsWith(version.content)) return;
    const parsed = parseLog(version);
    for (const event of parsed.events) {
      if (seen.has(event.id)) continue;
      const now = currentEvents.get(event.id);
      const where = { id, file: version.path, ...(version.commit && { commit: version.commit }) };
      if (!now) {
        seen.add(event.id);
        // An event that became unreadable is reported as event-invalid.
        const log = current.get(id)?.log;
        const isThere = new RegExp(`^[\\s-]*id: ["']?${event.id}\\b`, "m");
        if (log && logOf(current.get(id)).invalid.length > 0 && isThere.test(log.content)) continue;
        violations.push({
          ...where,
          kind: "event-deleted",
          detail: `event ${event.id} (${event.action} by ${event.actor} at ${event.ts}) was deleted`,
        });
        continue;
      }
      const differences = eventDifferences(event, now.event);
      if (now.item.id !== id && !formerIds.get(now.item.id)?.includes(id))
        differences.push(`item: ${id} -> ${now.item.id}`);
      if (differences.length === 0) continue;
      seen.add(event.id);
      violations.push({
        ...where,
        id: now.item.id,
        file: now.item.log!.path,
        kind: "event-rewritten",
        detail: `event ${event.id} was rewritten: ${differences.join("; ")}`,
      });
    }
  };
  for (const item of base.values()) if (item.log) checkKnownLog(item.log, item.id);
  const ticketVersions: { id: string; version: FileVersion }[] = [];
  for (const version of options.versions) {
    const identity = registerFileIdentity(version.path, registerPath);
    if (identity?.kind === "log") checkKnownLog(version, identity.id);
    else if (identity) ticketVersions.push({ id: identity.id, version });
  }

  // --- tickets that Git knows must still be there ---
  const missingTickets = new Set<string>();
  const checkTicketExists = (id: string, ticket: FileVersion): void => {
    if (missingTickets.has(id) || successors(id).some((item) => item.ticket)) return;
    missingTickets.add(id);
    violations.push({
      kind: "ticket-deleted",
      id,
      file: ticket.path,
      detail: "the ticket was deleted",
      ...(ticket.commit && { commit: ticket.commit }),
    });
  };
  for (const item of base.values()) if (item.ticket) checkTicketExists(item.id, item.ticket);
  for (const { id, version } of ticketVersions) checkTicketExists(id, version);

  // --- every value of a ticket field must come from the base or from an event ---
  const recordedValues = new Map<string, Map<string, Set<string>>>();
  const reported = new Set<string>();
  const unrecorded = (
    item: Item,
    field: string,
    from: string | undefined,
    to: string,
    file: FileVersion,
  ): void => {
    const key = JSON.stringify([item.id, field, to]);
    if (reported.has(key)) return;
    reported.add(key);
    count.changes += 1;
    count.missing += 1;
    violations.push({
      kind: "change-unrecorded",
      id: item.id,
      file: file.path,
      detail:
        from === undefined
          ? `${field}: ${auditValue(to)} is not recorded by any event`
          : `${field}: ${auditChange(from, to)} without an event`,
      ...(file.commit && { commit: file.commit }),
    });
  };
  const baseOwner = new Map<string, Item>();
  for (const item of base.values())
    if (item.log && item.log.content !== current.get(item.id)?.log?.content)
      for (const event of logOf(item).events) baseOwner.set(event.id, item);

  for (const item of current.values()) {
    const { events, invalid } = logOf(item);
    const recorded = new Map<string, Set<string>>();
    for (const event of events)
      for (const { field, from, to } of event.changes)
        recorded.set(
          field,
          (recorded.get(field) ?? new Set()).add(normalize(field, from)).add(normalize(field, to)),
        );
    recordedValues.set(item.id, recorded);
    const beforeItem =
      events.map((event) => baseOwner.get(event.id)).find((owner) => owner !== undefined) ??
      [item.id, ...(formerIds.get(item.id) ?? [])].map((id) => base.get(id)).find((it) => it);
    const before = valuesOf(beforeItem?.ticket);
    if (before)
      for (const field of REGISTER_EVENT_FIELDS)
        recorded.set(
          field,
          (recorded.get(field) ?? new Set()).add(normalize(field, before[field])),
        );
    if (unchanged(item)) continue;

    if (item.log) {
      const knownInvalid = new Set(logOf(beforeItem).invalid.map((entry) => entry.message));
      for (const problem of invalid) {
        if (knownInvalid.has(problem.message)) continue;
        count.changes += problem.changes;
        count.missing += problem.changes;
        violations.push({
          kind: "event-invalid",
          id: item.id,
          file: item.log.path,
          detail: problem.message,
        });
      }
      const chain = invalid.length === 0 ? chainProblem(events) : undefined;
      if (chain)
        violations.push({ kind: "event-chain", id: item.id, file: item.log.path, detail: chain });
    }

    // Replay the events after the base on the values at the base. An item without events at the
    // base is replayed from its start, because its first events then describe its whole history.
    const known = new Set(logOf(beforeItem).events.map((event) => event.id));
    const fromStart = known.size === 0 || !before;
    const values = new Map<string, string>(
      fromStart
        ? []
        : REGISTER_EVENT_FIELDS.map((field) => [field, normalize(field, before[field])]),
    );
    const held = new Map([...values].map(([field, value]) => [field, new Set([value])]));
    for (const event of events) {
      if (!fromStart && known.has(event.id)) continue;
      for (const change of event.changes) {
        if (change.field === "id" || change.field === "section") continue;
        if (!isKnownRegisterEventField(change.field)) continue;
        count.changes += 1;
        const { field } = change;
        const from = normalize(field, change.from);
        const to = normalize(field, change.to);
        const earlier = held.get(field) ?? new Set([""]);
        // Two events of one field may start from the same value: the sync puts the events of two
        // branches in one line. A start that the field never had means an edit without an event.
        if (!earlier.has(from) && item.log)
          unrecorded(item, field, values.get(field) ?? "", from, item.log);
        held.set(field, earlier.add(from).add(to));
        values.set(field, to);
      }
    }
    if (!item.ticket) continue; // reported as ticket-deleted
    const now = valuesOf(item.ticket);
    if (!now) {
      violations.push({
        kind: "ticket-unreadable",
        id: item.id,
        file: item.ticket.path,
        detail: "the fields of the ticket cannot be read",
      });
      continue;
    }
    for (const field of REGISTER_EVENT_FIELDS) {
      const from = values.get(field) ?? "";
      const to = normalize(field, now[field]);
      if (from !== to) unrecorded(item, field, from, to, item.ticket);
    }
  }

  // A value that a commit wrote and a later commit replaced shows only in the history.
  for (const { id, version } of ticketVersions) {
    const items = successors(id).filter((item) => item.ticket);
    const then = items.length > 0 ? valuesOf(version) : undefined;
    if (!then) continue;
    for (const field of REGISTER_EVENT_FIELDS) {
      const value = normalize(field, then[field]);
      if (value === "") continue;
      if (items.some((item) => recordedValues.get(item.id)?.get(field)?.has(value))) continue;
      unrecorded(items[0]!, field, undefined, value, version);
    }
  }
  return { violations, count };
}
