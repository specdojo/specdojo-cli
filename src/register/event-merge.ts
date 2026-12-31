// 統合 merge で登録簿の記帳ファイルが競合したときの解決処理。イベントファイルは追記型の記録なので、
// 両側のイベントの和集合（同一 id は 1 件）を時刻順に並べ、`previous_event_id` の連鎖を張り直す。
// 個票は exec branch 側を基準にし、統合先だけにあるイベントが変えたフィールドのうち、frontmatter の
// 復元できる既知の値と、統合先の個票に実在する未知の値を再構築する。統合先が消した未知の欄は消す。

import {
  isKnownRegisterEventField,
  readStoredRegisterEventsFromContent,
  serializeRegisterEvents,
  type RegisterEventChange,
  type StoredRegisterEventV1,
} from "./events.js";
import {
  applyRegisterItemFields,
  readSpecdojoFields,
  updateSpecdojoFields,
  CELL_NONE,
  CELL_TODO,
  REMOVE_REGISTER_ITEM_FIELD,
  type RegisterItemFieldUpdates,
} from "./item.js";

export type RegisterEventUnion =
  | {
      ok: true;
      content: string;
      events: StoredRegisterEventV1[];
      // 統合先（ours）にだけあったイベントの id。個票の再構築で使う。
      oursOnlyIds: Set<string>;
    }
  | { ok: false; reason: string };

function hasStatusChange(event: StoredRegisterEventV1): boolean {
  return event.changes.some((change) => change.field === "status");
}

// 両側とも古い順に並んでいる前提で、時刻順を保って 1 本にまとめる。同じ id は exec branch 側
// （theirs）の内容を採用して 1 件にする。同時刻の別イベントは、直前に出力したイベントを参照して
// いる側を優先し、判断できなければ統合先（ours）を先にする。
function interleaveEvents(
  ours: readonly StoredRegisterEventV1[],
  theirs: readonly StoredRegisterEventV1[],
): StoredRegisterEventV1[] {
  const theirsById = new Map(theirs.map((event) => [event.id, event]));
  const emitted = new Set<string>();
  const merged: StoredRegisterEventV1[] = [];
  let oursIndex = 0;
  let theirsIndex = 0;
  const emit = (event: StoredRegisterEventV1): void => {
    emitted.add(event.id);
    merged.push(theirsById.get(event.id) ?? event);
  };
  while (oursIndex < ours.length || theirsIndex < theirs.length) {
    const left = ours[oursIndex];
    const right = theirs[theirsIndex];
    if (left && emitted.has(left.id)) {
      oursIndex += 1;
      continue;
    }
    if (right && emitted.has(right.id)) {
      theirsIndex += 1;
      continue;
    }
    if (!left || !right) {
      const next = left ?? right;
      if (!next) break;
      emit(next);
      if (left) oursIndex += 1;
      else theirsIndex += 1;
      continue;
    }
    if (left.id === right.id) {
      emit(right);
      oursIndex += 1;
      theirsIndex += 1;
      continue;
    }
    const lastId = merged.at(-1)?.id;
    const takeRight =
      right.ts < left.ts ||
      (right.ts === left.ts &&
        right.previous_event_id === lastId &&
        left.previous_event_id !== lastId);
    if (takeRight) {
      emit(right);
      theirsIndex += 1;
    } else {
      emit(left);
      oursIndex += 1;
    }
  }
  return merged;
}

// 和集合で並べたイベントの連鎖を張り直す。統合先だけにある状態を変えないイベント（`update` など）は、
// 並べ替え後の直前の状態を引き継ぐ。状態遷移の連続性が崩れる場合（統合先だけに状態遷移がある
// など）は、和集合では解決できないとして理由を返す。
function relinkEvents(
  events: readonly StoredRegisterEventV1[],
  oursOnlyIds: ReadonlySet<string>,
  source: string,
): StoredRegisterEventV1[] | string {
  const relinked: StoredRegisterEventV1[] = [];
  let previous: StoredRegisterEventV1 | undefined;
  for (const original of events) {
    const event: StoredRegisterEventV1 = { ...original };
    delete event.previous_event_id;
    if (previous) {
      event.previous_event_id = previous.id;
      if (oursOnlyIds.has(event.id) && !hasStatusChange(event)) {
        event.from_status = previous.to_status;
        event.to_status = previous.to_status;
      }
      if (event.from_status !== previous.to_status) {
        return (
          `${source}: event ${event.id} starts at ${event.from_status ?? "null"} ` +
          `but follows ${previous.to_status} after the union`
        );
      }
    } else if (event.from_status !== null) {
      return `${source}: first event ${event.id} after the union is not an add event`;
    }
    relinked.push(event);
    previous = event;
  }
  return relinked;
}

// 統合先（ours）と exec branch（theirs）のイベントファイルを和集合で合わせる。
export function unionRegisterEventLogs(
  oursContent: string,
  theirsContent: string,
  source: string,
  eventPath?: string,
): RegisterEventUnion {
  let ours: StoredRegisterEventV1[];
  let theirs: StoredRegisterEventV1[];
  try {
    ours = readStoredRegisterEventsFromContent(oursContent, source);
    theirs = readStoredRegisterEventsFromContent(theirsContent, source);
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.message : String(error) };
  }
  const theirsIds = new Set(theirs.map((event) => event.id));
  const oursOnlyIds = new Set(
    ours.filter((event) => !theirsIds.has(event.id)).map((event) => event.id),
  );
  const relinked = relinkEvents(interleaveEvents(ours, theirs), oursOnlyIds, source);
  if (typeof relinked === "string") return { ok: false, reason: relinked };
  return {
    ok: true,
    content: serializeRegisterEvents(relinked, eventPath),
    events: relinked,
    oursOnlyIds,
  };
}

function isUnsetValue(value: string): boolean {
  return ["", CELL_NONE, CELL_TODO].includes(value.trim());
}

// イベントの変更値を個票 frontmatter の値へ写す。本文（title / description）、状態遷移に伴う
// フィールド（status / block_reason / conclusion / completed）、表示用に暦日へ変換された
// registered は、イベントから元の値を復元できないため対象外とする。
function fieldUpdateFromChange(change: RegisterEventChange): RegisterItemFieldUpdates | undefined {
  const value = change.to.trim();
  const isUnset = isUnsetValue(value);
  switch (change.field) {
    case "type":
      return isUnset ? undefined : { item_type: value };
    case "track":
      return { track: isUnset ? REMOVE_REGISTER_ITEM_FIELD : value };
    case "start_on":
      return { start_on: isUnset ? REMOVE_REGISTER_ITEM_FIELD : value };
    case "priority":
      return isUnset ? undefined : { priority: value };
    case "difficulty":
      return isUnset
        ? { difficulty: REMOVE_REGISTER_ITEM_FIELD }
        : ["hard", "medium", "easy"].includes(value)
          ? { difficulty: value as "hard" | "medium" | "easy" }
          : undefined;
    case "owner":
      return { owner: isUnset ? null : value };
    case "due":
      return {
        due_on:
          value === CELL_TODO
            ? REMOVE_REGISTER_ITEM_FIELD
            : value === CELL_NONE || value === ""
              ? null
              : value,
      };
    case "approach":
      return { approach: isUnset ? REMOVE_REGISTER_ITEM_FIELD : value };
    case "target_path":
    case "target_rulebook":
      return { [change.field]: isUnset ? REMOVE_REGISTER_ITEM_FIELD : value };
    case "targets":
    case "sources":
    case "domains":
    case "depends_on":
    case "derived_from": {
      if (isUnset) return { [change.field]: REMOVE_REGISTER_ITEM_FIELD };
      try {
        const parsed = JSON.parse(value) as unknown;
        return Array.isArray(parsed) && parsed.every((ref) => typeof ref === "string")
          ? { [change.field]: parsed }
          : undefined;
      } catch {
        return undefined;
      }
    }
    case "autopilot":
      return isUnset
        ? { autopilot: REMOVE_REGISTER_ITEM_FIELD }
        : value === "approved"
          ? { autopilot: "approved" }
          : undefined;
    case "commit_type":
      return isUnset ? { commit_type: REMOVE_REGISTER_ITEM_FIELD } : { commit_type: value };
    case "commit_scope":
      return isUnset ? { commit_scope: REMOVE_REGISTER_ITEM_FIELD } : { commit_scope: value };
    case "read_only":
      return isUnset
        ? { read_only: REMOVE_REGISTER_ITEM_FIELD }
        : value === "true"
          ? { read_only: true }
          : undefined;
    case "status":
    case "title":
    case "description":
    case "input":
    case "registered":
    case "completed":
    case "conclusion":
    case "block_reason":
    case "id":
    case "section":
      return undefined;
    default:
      // 記帳の欄を足したら、個票へ写すか対象外にするかを上で決める（決めるまで型検査が通らない）。
      return change.field satisfies never;
  }
}

export type RegisterTicketRebuild = {
  content: string;
  // 統合先のイベントから反映したフィールド名。
  appliedFields: string[];
};

// exec branch 側の個票へ、統合先だけにあるイベントの変更を反映する。同じフィールドを後から
// exec branch 側のイベントが変えている場合は、後の変更（exec branch 側）を残す。
export function rebuildRegisterTicketFromEvents(
  theirsTicketContent: string,
  events: readonly StoredRegisterEventV1[],
  oursOnlyIds: ReadonlySet<string>,
  oursTicketContent?: string,
): RegisterTicketRebuild {
  const lastWriter = new Map<
    string,
    { oursOnly: boolean; change: StoredRegisterEventV1["changes"][number] }
  >();
  for (const event of events) {
    for (const change of event.changes) {
      lastWriter.set(change.field, { oursOnly: oursOnlyIds.has(event.id), change });
    }
  }
  let updates: RegisterItemFieldUpdates = {};
  const appliedFields: string[] = [];
  const unknownUpdates = new Map<string, unknown>();
  const removedUnknownFields: string[] = [];
  const oursFields = oursTicketContent ? readSpecdojoFields(oursTicketContent) : undefined;
  for (const [field, writer] of lastWriter) {
    if (!writer.oursOnly) continue;
    if (!isKnownRegisterEventField(field)) {
      if (oursFields && Object.hasOwn(oursFields, field)) {
        unknownUpdates.set(field, oursFields[field]);
        appliedFields.push(field);
      } else if (
        // 記帳の値と統合先の個票の両方が「無い」と示すときだけ消す。個票に無いだけでは、記帳と
        // 個票で名前の違う欄（既知の欄の due と due_on のような組）かもしれない。
        oursFields &&
        isUnsetValue(writer.change.to) &&
        Object.hasOwn(readSpecdojoFields(theirsTicketContent), field)
      ) {
        removedUnknownFields.push(field);
        appliedFields.push(field);
      }
      continue;
    }
    const update = fieldUpdateFromChange({ ...writer.change, field });
    if (!update) continue;
    updates = { ...updates, ...update };
    appliedFields.push(field);
  }
  if (appliedFields.length === 0) return { content: theirsTicketContent, appliedFields };
  return {
    content:
      unknownUpdates.size > 0 || removedUnknownFields.length > 0
        ? updateSpecdojoFields(applyRegisterItemFields(theirsTicketContent, updates), (fields) => {
            for (const [field, value] of unknownUpdates) fields[field] = value;
            for (const field of removedUnknownFields) delete fields[field];
          })
        : applyRegisterItemFields(theirsTicketContent, updates),
    appliedFields: appliedFields.sort(),
  };
}
