import { schemaModelineRef } from "../shared/schema-modeline.js";
// Register の現在値は個票 frontmatter、変更履歴は events/pjr-XXXX.yaml が正本である。
// イベントは項目ごとの YAML 配列へ古い順に追記し、個票本文の変更と監査履歴の差分を分離する。

import { createHash, randomUUID } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { dump, load } from "../shared/yaml.js";
import {
  CELL_NONE,
  displayIdFromTicketFilename,
  readRegisterItemContent,
  readSpecdojoFields,
  toDisplayItem,
  VALID_STATUSES,
} from "./item.js";
import { isRepositoryName } from "../shared/repository-name.js";
import { isUtcIsoSeconds, nowUtcIsoSeconds } from "../shared/time.js";

export const REGISTER_EVENTS_DIRNAME = "events";
const REGISTER_EVENTS_SCHEMA_RELATIVE = "docs/specdojo/schemas/v1/register-events.schema.yaml";

// 上位の `.git` でルートを確認し、ソースでは相対パス、利用リポジトリでは公開 URL を使う。
export function registerEventsSchemaModeline(eventPath: string): string | undefined {
  const absolute = resolve(eventPath);
  let root: string | undefined;
  for (let dir = dirname(absolute); ; dir = dirname(dir)) {
    if (existsSync(join(dir, ".git"))) {
      root = dir;
      break;
    }
    if (dirname(dir) === dir) break;
  }
  if (!root) return undefined;
  const ref = schemaModelineRef(absolute, REGISTER_EVENTS_SCHEMA_RELATIVE);
  return `# yaml-language-server: $schema=${ref}`;
}

export const REGISTER_EVENT_FIELDS = [
  "status",
  "title",
  "description",
  "input",
  "type",
  "track",
  "domains",
  "priority",
  "difficulty",
  "owner",
  "registered",
  "start_on",
  "due",
  "completed",
  "conclusion",
  "block_reason",
  "approach",
  "targets",
  "sources",
  "target_path",
  "target_rulebook",
  "derived_from",
  "depends_on",
  "autopilot",
  "commit_type",
  "commit_scope",
  "read_only",
] as const;

export type RegisterEventField = (typeof REGISTER_EVENT_FIELDS)[number];

export type RegisterEventChange = {
  field: RegisterEventField | "id" | "section";
  from: string;
  to: string;
};

export const REGISTER_EVENT_ACTIONS = [
  "add",
  "start",
  "wait",
  "review",
  "close",
  "reject",
  "defer",
  "reopen",
  "update",
  "renumber",
  "migrate",
  // project 間の受信箱で、受け手が仕分けた記録。状態は変えない（PJR-H9JD）。
  "triage",
] as const;

export type RegisterEventAction = (typeof REGISTER_EVENT_ACTIONS)[number];

export type RegisterEventV1 = {
  v: 1;
  id: string;
  ts: string;
  action: RegisterEventAction;
  actor: string;
  from_status: string | null;
  to_status: string;
  reason: string;
  changes: RegisterEventChange[];
  previous_event_id?: string;
  legacy_commit?: string;
  // add だけが持つ。別の project から起票されたとき、起票した側の project ID（PJR-H9JD）。
  origin_project?: string;
  // add だけが持ち、origin_project と組で残す。起票した側が受け手と別のリポジトリのとき、
  // そのリポジトリの名前（主の作業ツリーのディレクトリ名）。受け手と同じ ID の project から
  // 来た項目を受け手の項目と区別する（PJR-ERGC）。
  origin_repository?: string;
  // update だけが持つ。autopilot を approved にした根拠の承認済みの実行計画（PJR-4H83）。
  // この project から見た `<coordinated_by.project>:PJR-XXXX`。
  approval_ref?: string;
};

// 保存済みの記帳は、新しい CLI が追加した欄も失わずに読み書きする。
// 新規作成には引き続き RegisterEventV1 と厳格な検査を使う。
export type StoredRegisterEventV1 = Omit<RegisterEventV1, "changes"> & {
  changes: { field: string; from: string; to: string }[];
};

export function isKnownRegisterEventField(field: string): field is RegisterEventChange["field"] {
  return [...REGISTER_EVENT_FIELDS, "id", "section"].includes(field as RegisterEventField);
}

export function knownRegisterEvent(event: StoredRegisterEventV1): RegisterEventV1 {
  return {
    ...event,
    changes: event.changes.filter((change): change is RegisterEventChange =>
      isKnownRegisterEventField(change.field),
    ),
  };
}

const warnedUnknownFields = new Set<string>();

export const REGISTER_EVENT_ID_RE = /^reg_[a-f0-9]{32}$/;
export const REGISTER_ORIGIN_PROJECT_RE = /^[a-z0-9][a-z0-9-]{0,62}$/;
export const REGISTER_APPROVAL_REF_RE =
  /^[a-z0-9][a-z0-9-]{0,99}:PJR-[0-9ABCDEFGHJKMNPQRSTVWXYZ]{4}$/;

/** ディレクトリ名を `origin_repository` に使える名前へそろえる（使えない文字は `-`）。 */
export function registerOriginRepositoryName(directoryName: string): string {
  const name = directoryName
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/^[^A-Za-z0-9]+/, "")
    .slice(0, 100);
  return name || "repository";
}
const REGISTER_EVENT_FILENAME_RE = /^pjr-([0-9abcdefghjkmnpqrstvwxyz]{4})\.yaml$/;

type RegisterFieldValues = Record<RegisterEventField, string>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function registerEventFilename(displayId: string): string {
  return `${displayId.toLowerCase()}.yaml`;
}

export function displayIdFromRegisterEventFilename(filename: string): string | undefined {
  const match = REGISTER_EVENT_FILENAME_RE.exec(filename);
  return match ? `PJR-${match[1].toUpperCase()}` : undefined;
}

export function registerEventFilePath(projectRegisterPath: string, displayId: string): string {
  return join(projectRegisterPath, REGISTER_EVENTS_DIRNAME, registerEventFilename(displayId));
}

export function registerEventFieldValues(
  content: string | undefined,
  filename: string,
  timeZone: string,
): RegisterFieldValues | undefined {
  if (content === undefined) return undefined;
  const parsed = readRegisterItemContent(content, filename);
  if (!parsed) return undefined;
  const item = toDisplayItem(parsed.item, timeZone);
  return {
    status: item.status,
    title: item.title,
    description: item.description,
    input: item.inputs?.length ? JSON.stringify(item.inputs) : CELL_NONE,
    type: item.type,
    track: item.track ?? CELL_NONE,
    domains: item.domains ? JSON.stringify(item.domains) : CELL_NONE,
    priority: item.priority,
    difficulty: item.difficulty ?? CELL_NONE,
    owner: item.owner,
    registered: item.registered,
    start_on: item.startOn ?? CELL_NONE,
    due: item.due,
    completed: item.completed,
    conclusion: item.conclusion,
    block_reason: parsed.blockReason,
    approach: item.approach ?? CELL_NONE,
    targets: item.targets ? JSON.stringify(item.targets) : CELL_NONE,
    target_path: item.targetPath ?? CELL_NONE,
    target_rulebook: item.targetRulebook ?? CELL_NONE,
    sources: item.sources ? JSON.stringify(item.sources) : CELL_NONE,
    derived_from: item.derivedFrom ? JSON.stringify(item.derivedFrom) : CELL_NONE,
    depends_on: item.dependsOn ? JSON.stringify(item.dependsOn) : CELL_NONE,
    autopilot: item.autopilot ?? CELL_NONE,
    commit_type: item.commitType ?? CELL_NONE,
    commit_scope: item.commitScope ?? CELL_NONE,
    read_only: item.readOnly ? "true" : CELL_NONE,
  };
}

function isUnsetFieldValue(value: string): boolean {
  return value === "" || value === CELL_NONE;
}

export function diffRegisterEventFields(
  before: RegisterFieldValues | undefined,
  after: RegisterFieldValues | undefined,
): RegisterEventChange[] {
  const changes: RegisterEventChange[] = [];
  for (const field of REGISTER_EVENT_FIELDS) {
    const from = before?.[field] ?? "";
    const to = after?.[field] ?? "";
    if (isUnsetFieldValue(from) && isUnsetFieldValue(to)) continue;
    if (from !== to) changes.push({ field, from, to });
  }
  return changes;
}

function randomEventId(): string {
  return `reg_${randomUUID().replaceAll("-", "")}`;
}

export function deterministicRegisterEventId(seed: string): string {
  return `reg_${createHash("sha256").update(seed).digest("hex").slice(0, 32)}`;
}

export function buildRegisterEvent(opts: {
  beforeContent?: string;
  afterContent: string;
  filename: string;
  timeZone: string;
  action: RegisterEventAction;
  actor: string;
  reason: string;
  ts?: string;
  id?: string;
  legacyCommit?: string;
  extraChanges?: RegisterEventChange[];
  originProject?: string;
  originRepository?: string;
  approvalRef?: string;
}): RegisterEventV1 | undefined {
  const before = registerEventFieldValues(opts.beforeContent, opts.filename, opts.timeZone);
  const after = registerEventFieldValues(opts.afterContent, opts.filename, opts.timeZone);
  if (!after) throw new Error(`cannot build register event for invalid item: ${opts.filename}`);
  const changes = [...(opts.extraChanges ?? []), ...diffRegisterEventFields(before, after)];
  if (changes.length === 0) return undefined;

  const actor = opts.actor.trim();
  const reason = opts.reason.trim();
  if (actor === "") throw new Error("register event actor must not be empty");
  if (reason === "") throw new Error("register event reason must not be empty");

  const event: RegisterEventV1 = {
    v: 1,
    id: opts.id ?? randomEventId(),
    ts: opts.ts ?? nowUtcIsoSeconds(),
    action: opts.action,
    actor,
    from_status: before?.status ?? null,
    to_status: after.status,
    reason,
    changes,
  };
  if (opts.legacyCommit) event.legacy_commit = opts.legacyCommit;
  const originProject = opts.originProject?.trim();
  if (originProject) {
    if (opts.action !== "add") throw new Error("origin_project is recorded only on add events");
    if (!REGISTER_ORIGIN_PROJECT_RE.test(originProject)) {
      throw new Error(`Invalid origin project: "${originProject}"`);
    }
    event.origin_project = originProject;
  }
  const originRepository = opts.originRepository?.trim();
  if (originRepository) {
    if (!originProject) throw new Error("origin_repository is recorded only with origin_project");
    if (!isRepositoryName(originRepository)) {
      throw new Error(`Invalid origin repository: "${originRepository}"`);
    }
    event.origin_repository = originRepository;
  }
  const approvalRef = opts.approvalRef?.trim();
  if (approvalRef) {
    if (opts.action !== "update") throw new Error("approval_ref is recorded only on update events");
    if (!REGISTER_APPROVAL_REF_RE.test(approvalRef)) {
      throw new Error(`Invalid approval ref: "${approvalRef}". Use <project>:PJR-XXXX`);
    }
    event.approval_ref = approvalRef;
  }
  return event;
}

export function validateRegisterEventShape(value: unknown, source: string): string[] {
  return validateEventShape(value, source, false);
}

/** Like `validateRegisterEventShape`, but accepts fields that a newer CLI added. */
export function validateStoredRegisterEventShape(value: unknown, source: string): string[] {
  return validateEventShape(value, source, true);
}

function validateEventShape(value: unknown, source: string, allowUnknownFields: boolean): string[] {
  const errors: string[] = [];
  const error = (message: string): void => {
    errors.push(`${source}: ${message}`);
  };
  if (!isRecord(value)) {
    error("event must be an object");
    return errors;
  }
  if (value.v !== 1) error("v must be 1");
  if (typeof value.id !== "string" || !REGISTER_EVENT_ID_RE.test(value.id)) {
    error("id must match reg_<32 lowercase hex characters>");
  }
  if (typeof value.ts !== "string" || !isUtcIsoSeconds(value.ts)) {
    error("ts must be UTC ISO seconds like 2026-03-05T03:10:00Z");
  }
  if (
    typeof value.action !== "string" ||
    !(REGISTER_EVENT_ACTIONS as readonly string[]).includes(value.action)
  ) {
    error(`action must be one of ${REGISTER_EVENT_ACTIONS.join(", ")}`);
  }
  if (typeof value.actor !== "string" || value.actor.trim() === "") {
    error("actor must be a non-empty string");
  }
  if (
    value.from_status !== null &&
    (typeof value.from_status !== "string" ||
      !(VALID_STATUSES as readonly string[]).includes(value.from_status))
  ) {
    error(`from_status must be null or one of ${VALID_STATUSES.join(", ")}`);
  }
  if (
    typeof value.to_status !== "string" ||
    !(VALID_STATUSES as readonly string[]).includes(value.to_status)
  ) {
    error(`to_status must be one of ${VALID_STATUSES.join(", ")}`);
  }
  if (typeof value.reason !== "string" || value.reason.trim() === "") {
    error("reason must be a non-empty string");
  }
  if (!Array.isArray(value.changes) || value.changes.length === 0) {
    error("changes must be a non-empty array");
  } else {
    value.changes.forEach((change, index) => {
      if (!isRecord(change)) {
        error(`changes[${index}] must be an object`);
        return;
      }
      if (
        typeof change.field !== "string" ||
        change.field.trim() === "" ||
        (!allowUnknownFields && !isKnownRegisterEventField(change.field))
      ) {
        error(`changes[${index}].field is invalid`);
      }
      if (typeof change.from !== "string") error(`changes[${index}].from must be a string`);
      if (typeof change.to !== "string") error(`changes[${index}].to must be a string`);
    });
  }
  if (
    value.previous_event_id !== undefined &&
    (typeof value.previous_event_id !== "string" ||
      !REGISTER_EVENT_ID_RE.test(value.previous_event_id))
  ) {
    error("previous_event_id must be a register event id");
  }
  if (value.legacy_commit !== undefined && typeof value.legacy_commit !== "string") {
    error("legacy_commit must be a string");
  }
  if (value.origin_project !== undefined) {
    if (
      typeof value.origin_project !== "string" ||
      !REGISTER_ORIGIN_PROJECT_RE.test(value.origin_project)
    ) {
      error("origin_project must be a project ID");
    } else if (value.action !== "add") {
      error("origin_project is allowed only on add events");
    }
  }
  if (value.origin_repository !== undefined) {
    if (!isRepositoryName(value.origin_repository)) {
      error("origin_repository must be a repository name");
    } else if (value.origin_project === undefined) {
      error("origin_repository is allowed only with origin_project");
    }
  }
  if (value.approval_ref !== undefined) {
    if (
      typeof value.approval_ref !== "string" ||
      !REGISTER_APPROVAL_REF_RE.test(value.approval_ref)
    ) {
      error("approval_ref must be <project>:PJR-XXXX");
    } else if (value.action !== "update") {
      error("approval_ref is allowed only on update events");
    }
  }
  return errors;
}

export function readRegisterEventsFromContent(content: string, source: string): RegisterEventV1[] {
  return readStoredRegisterEventsFromContent(content, source).map(knownRegisterEvent);
}

/** 追記・マージ用。未知の欄も保持するが、形と値の型の検査は省かない。 */
export function readStoredRegisterEventsFromContent(
  content: string,
  source: string,
): StoredRegisterEventV1[] {
  let parsed: unknown;
  try {
    parsed = load(content);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`${source}: invalid register event YAML: ${detail}`);
  }
  if (!Array.isArray(parsed)) throw new Error(`${source}: register event file must be an array`);
  const events: StoredRegisterEventV1[] = [];
  parsed.forEach((event, index) => {
    const errors = validateEventShape(event, `${source}[${index}]`, true);
    if (errors.length > 0) throw new Error(errors.join("; "));
    events.push(event as StoredRegisterEventV1);
  });
  for (const event of events) {
    for (const change of event.changes) {
      if (isKnownRegisterEventField(change.field)) continue;
      const key = JSON.stringify([resolve(source), change.field]);
      if (warnedUnknownFields.has(key)) continue;
      warnedUnknownFields.add(key);
      console.error(
        `WARN: ${source}: unknown register event field ${JSON.stringify(change.field)}; omitted from display and aggregation, preserved on append`,
      );
    }
  }
  return events;
}

export function serializeRegisterEvents(
  events: readonly StoredRegisterEventV1[],
  eventPath?: string,
): string {
  const modeline = eventPath ? registerEventsSchemaModeline(eventPath) : undefined;
  return `${modeline ? `${modeline}\n` : ""}${dump([...events], {
    lineWidth: -1,
    noRefs: true,
    quoteStyle: "double",
  })}`;
}

export function appendRegisterEvent(
  content: string | undefined,
  event: RegisterEventV1,
  eventPath?: string,
): string {
  const source = eventPath ?? "register event file";
  const errors = validateRegisterEventShape(event, source);
  if (errors.length > 0) throw new Error(errors.join("; "));
  const events = content ? readStoredRegisterEventsFromContent(content, source) : [];
  if (events.some((existing) => existing.id === event.id))
    return content ?? serializeRegisterEvents(events, eventPath);
  const previous = events.at(-1);
  const next: RegisterEventV1 = previous
    ? { ...event, previous_event_id: previous.id }
    : { ...event };
  return serializeRegisterEvents([...events, next], eventPath);
}

export function validateRegisterEventLog(
  ticketContent: string,
  eventContent: string,
  ticketFilename: string,
  eventFilename: string,
  timeZone: string,
): string[] {
  let events: RegisterEventV1[];
  try {
    events = readRegisterEventsFromContent(eventContent, eventFilename);
  } catch (error) {
    return [error instanceof Error ? error.message : String(error)];
  }
  if (events.length === 0) return [`${eventFilename}: event log must not be empty`];

  const errors: string[] = [];
  const ids = new Set<string>();
  let previous: RegisterEventV1 | undefined;
  for (const event of events) {
    if (ids.has(event.id)) errors.push(`${eventFilename}: duplicate register event id ${event.id}`);
    ids.add(event.id);
    if (previous) {
      if (event.previous_event_id !== previous.id) {
        errors.push(
          `${eventFilename}: event ${event.id} does not reference previous event ${previous.id}`,
        );
      }
      if (event.ts < previous.ts) {
        errors.push(`${eventFilename}: event ${event.id} timestamp precedes the previous event`);
      }
      if (event.from_status !== previous.to_status) {
        errors.push(
          `${eventFilename}: event ${event.id} starts at ${event.from_status ?? "null"}, expected ${previous.to_status}`,
        );
      }
    } else if (event.previous_event_id !== undefined) {
      errors.push(`${eventFilename}: first event must not have previous_event_id`);
    }
    const statusChange = event.changes.find((change) => change.field === "status");
    if (statusChange) {
      const expectedFrom = event.from_status ?? "";
      if (statusChange.from !== expectedFrom || statusChange.to !== event.to_status) {
        errors.push(
          `${eventFilename}: event ${event.id} status change disagrees with transition fields`,
        );
      }
    } else if (event.from_status !== event.to_status) {
      errors.push(
        `${eventFilename}: event ${event.id} changes status without a status change entry`,
      );
    }
    previous = event;
  }

  const current = registerEventFieldValues(ticketContent, ticketFilename, timeZone);
  if (!current) return [...errors, `${ticketFilename}: cannot read current register item state`];
  if (previous?.to_status !== current.status) {
    errors.push(
      `${eventFilename}: latest event status ${previous?.to_status ?? CELL_NONE} does not match ${ticketFilename} item_status ${current.status}`,
    );
  }
  return errors;
}

export function validateRegisterEventDocs(projectRegisterPath: string, timeZone: string): string[] {
  if (!existsSync(projectRegisterPath)) return [];
  const errors: string[] = [];
  const eventIds = new Map<string, string>();
  const tickets = new Map<string, { filename: string; content: string }>();
  for (const entry of readdirSync(projectRegisterPath, { withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const id = displayIdFromTicketFilename(entry.name);
    if (!id) continue;
    const content = readFileSync(join(projectRegisterPath, entry.name), "utf8");
    if (readSpecdojoFields(content).register_events !== undefined) {
      errors.push(
        `${entry.name}: register_events must be stored in events/${registerEventFilename(id)}`,
      );
    }
    tickets.set(id, { filename: entry.name, content });
  }

  const eventsPath = join(projectRegisterPath, REGISTER_EVENTS_DIRNAME);
  if (!existsSync(eventsPath)) {
    return tickets.size > 0
      ? [...errors, `${REGISTER_EVENTS_DIRNAME}/: register event directory not found`]
      : errors;
  }
  const seenItems = new Set<string>();
  const entries = readdirSync(eventsPath, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const id = displayIdFromRegisterEventFilename(entry.name);
    if (!id) {
      if (entry.name.endsWith(".yaml"))
        errors.push(`${entry.name}: invalid register event filename`);
      continue;
    }
    seenItems.add(id);
    const ticket = tickets.get(id);
    if (!ticket) {
      errors.push(`${entry.name}: no matching register item for ${id}`);
      continue;
    }
    const content = readFileSync(join(eventsPath, entry.name), "utf8");
    errors.push(
      ...validateRegisterEventLog(
        ticket.content,
        content,
        ticket.filename,
        join(eventsPath, entry.name),
        timeZone,
      ),
    );
    let events: RegisterEventV1[];
    try {
      events = readRegisterEventsFromContent(content, join(eventsPath, entry.name));
    } catch {
      continue;
    }
    for (const event of events) {
      const previous = eventIds.get(event.id);
      if (previous) {
        errors.push(`${event.id}: duplicate register event ID in ${previous} and ${entry.name}`);
      } else {
        eventIds.set(event.id, entry.name);
      }
    }
  }
  for (const [id, ticket] of tickets) {
    if (!seenItems.has(id)) {
      errors.push(
        `${ticket.filename}: missing register event file events/${registerEventFilename(id)}`,
      );
    }
  }
  return errors;
}
