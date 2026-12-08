import { createHash, randomInt } from "node:crypto";
import { SHORT_ID_ALPHABET } from "./id-alphabet.js";

/** Keeps a project-qualified worktree name within the Windows path allowance. */
export const SCHEDULE_TASK_ID_LIMIT = 28;

// Recognize the first implementation's IDs only when reading existing tracks/history.
function legacyHashPrefix(track: string): string {
  return `T-H${createHash("sha256").update(track.toUpperCase()).digest("hex").slice(0, 8)}-`;
}

export function isCompactScheduleTaskId(id: string): boolean {
  return /^T-H[0-9a-f]{8}-[0-9a-f]{16}$/.test(id) || /^T-.+-[0-9A-HJKMNP-TV-Z]{4}$/.test(id);
}

export function taskBelongsToTrack(id: string, track: string): boolean {
  return (
    id.startsWith(`T-${track.toUpperCase()}-`) ||
    (/^T-H[0-9a-f]{8}-[0-9a-f]{16}$/.test(id) && id.startsWith(legacyHashPrefix(track)))
  );
}

export type ScheduleTaskIdentity = {
  id?: string;
  local_id?: string;
  phase_suffix?: string;
  phase_set?: string;
  phase_id?: string;
  cycle?: number;
  iteration?: number;
  target_local_ids?: string[];
};

export function scheduleTaskKey(task: ScheduleTaskIdentity): string {
  return JSON.stringify([
    task.local_id ?? null,
    task.phase_suffix ?? null,
    task.phase_set ?? null,
    task.phase_id ?? null,
    task.cycle ?? null,
    task.iteration ?? null,
  ]);
}

export function legacyScheduleTaskId(track: string, task: ScheduleTaskIdentity): string {
  const suffix =
    (task.cycle === undefined ? "" : `-C${String(task.cycle).padStart(2, "0")}`) +
    (task.iteration === undefined ? "" : `-I${String(task.iteration).padStart(2, "0")}`);
  return `T-${track.toUpperCase()}-${task.local_id ?? task.phase_id}-${task.phase_suffix}${suffix}`;
}

/** Reserve every saved and retired ID before drawing, including IDs removed by this build. */
export function allocateScheduleTaskId(
  track: string,
  reserved: Set<string>,
  draw: () => string = () =>
    Array.from({ length: 4 }, () => SHORT_ID_ALPHABET[randomInt(SHORT_ID_ALPHABET.length)]).join(
      "",
    ),
): string {
  const prefix = `T-${track.toUpperCase()}-`;
  if (prefix.length + 4 > SCHEDULE_TASK_ID_LIMIT) {
    throw new Error(
      `Track '${track}' is too long for T-<TRACK>-<4 characters> (limit ${SCHEDULE_TASK_ID_LIMIT}); rename the track to at most 21 characters before rebuilding.`,
    );
  }
  const capacity = SHORT_ID_ALPHABET.length ** 4;
  const used = [...reserved].filter(
    (id) => id.startsWith(prefix) && id.length === prefix.length + 4,
  ).length;
  if (used >= capacity) throw new Error(`Task ID space exhausted for track '${track}'.`);
  for (let attempt = 0; attempt < capacity; attempt++) {
    const id = prefix + draw();
    if (!reserved.has(id)) {
      reserved.add(id);
      return id;
    }
  }
  throw new Error(`Could not draw an unused task ID for track '${track}'.`);
}

export function scheduleTaskContext(task?: ScheduleTaskIdentity): string {
  if (!task) return "-";
  const artifact = task.local_id ?? task.target_local_ids?.join(", ") ?? "-";
  const phase = [task.phase_set, task.phase_id, task.phase_suffix].filter(Boolean).join("/") || "-";
  return `${artifact} ${phase}${task.cycle === undefined ? "" : ` C${task.cycle}`}${task.iteration === undefined ? "" : ` I${task.iteration}`}`;
}
