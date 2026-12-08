// exec のイベントの置き場と名前（PJR-G2CC）。
// 新しい置き場: `exec/events/<タスク ID>/<UTC>-<乱数 8 桁>[-<連番>].json`。`by` と `type` は中身だけに持つ。
// 昔の置き場: `exec/events/<UTC>_<by>_<タスク ID>_<type>_<乱数>[-<連番>].json`（v1 の間は読み続ける）。
import path from "node:path";
import { safeSlug, tsForFilenameUtc } from "./shared.js";
import type { ExecEventV1 } from "./types.js";

// 8 桁が今の乱数。4 桁は乱数を広げる前（〜2026-09）のファイル名で、移した後もそのまま残る。
export const EVENT_RANDOM_SUFFIX = /^(?:[0-9a-f]{8}|[0-9a-f]{4})(?:-[1-9][0-9]*)?\.json$/u;

export type EventPathLayout = "task-directory" | "legacy";

/** Directory below `exec/events/` that holds the events of one task. */
export function eventTaskDirectoryName(taskId: string): string {
  return safeSlug(taskId);
}

/** File name prefix of an event in the task directory; the random part follows it. */
export function eventFilePrefix(event: Pick<ExecEventV1, "ts">): string {
  return `${tsForFilenameUtc(event.ts)}-`;
}

/** File name prefix of an event in the legacy flat layout. */
export function legacyEventFilePrefix(
  event: Pick<ExecEventV1, "ts" | "by" | "task_id" | "type">,
): string {
  return `${tsForFilenameUtc(event.ts)}_${safeSlug(event.by)}_${safeSlug(event.task_id)}_${event.type}_`;
}

/** Path of an event relative to `exec/events/` for the random part and collision suffix. */
export function eventRelativePath(event: ExecEventV1, suffix: string): string {
  return path.join(eventTaskDirectoryName(event.task_id), `${eventFilePrefix(event)}${suffix}`);
}

/**
 * Layout and random part (with collision suffix and `.json`) of an event path relative to
 * `exec/events/`, or undefined when the path follows neither rule for the event's contents.
 */
export function classifyEventPath(
  relativePath: string,
  event: ExecEventV1,
): { layout: EventPathLayout; suffix: string } | undefined {
  const parts = relativePath.replaceAll("\\", "/").split("/");
  if (parts.length === 2 && parts[0] === eventTaskDirectoryName(event.task_id)) {
    const prefix = eventFilePrefix(event);
    const suffix = parts[1]!.slice(prefix.length);
    if (parts[1]!.startsWith(prefix) && EVENT_RANDOM_SUFFIX.test(suffix)) {
      return { layout: "task-directory", suffix };
    }
    return undefined;
  }
  if (parts.length === 1) {
    const prefix = legacyEventFilePrefix(event);
    const suffix = parts[0]!.slice(prefix.length);
    if (parts[0]!.startsWith(prefix) && EVENT_RANDOM_SUFFIX.test(suffix)) {
      return { layout: "legacy", suffix };
    }
  }
  return undefined;
}

/**
 * The legacy file name of an event, used to order events of the same second the same way in
 * both layouts. A task-directory event maps back to the legacy name it had (or would have had);
 * any other file keeps its own base name.
 */
export function eventOrderName(file: string, event: ExecEventV1): string {
  const name = path.basename(file);
  const directory = path.basename(path.dirname(file));
  const relative = `${directory}/${name}`;
  const classified = classifyEventPath(relative, event);
  if (classified?.layout === "task-directory") {
    return `${legacyEventFilePrefix(event)}${classified.suffix}`;
  }
  return name;
}
