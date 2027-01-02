// 伝言の相手が、今どのくらい早く気づけるか（PJR-92JY）。プロセスの番号はホストとコンテナで違うため使わず、
// `attach` の状態のファイルと、受信箱を最後に見た時刻だけで見分ける。
import { readFileSync } from "node:fs";
import type { CoordinatorLocation } from "../coordinator/approval.js";
import { registerChangesCursorPath } from "../register/changes-cursor.js";
import { IDLE_SCREEN_PATTERNS } from "./attach-idle.js";
import { attachStatusPathFromCursor } from "./attach-status.js";
import { readInboxSeen } from "./message-inbox.js";

/**
 * `attached` は `attach` が動き、画面に知らせを入れられる。`recent` は最近受信箱を見た。`absent` は
 * どちらでもない。
 */
export type RecipientState = "attached" | "recent" | "absent";

const ATTACH_FRESH_MS = 90_000;
const SEEN_RECENT_MS = 60 * 60_000;

function isWithin(time: unknown, now: Date, limitMs: number): boolean {
  return typeof time === "string" && Math.abs(now.getTime() - Date.parse(time)) <= limitMs;
}

function isAttached(location: CoordinatorLocation, now: Date): boolean {
  try {
    const cursor = registerChangesCursorPath(location.repoRoot, location.projectId);
    const status = JSON.parse(readFileSync(attachStatusPathFromCursor(cursor), "utf8")) as {
      provider?: unknown;
      updated_at?: unknown;
      watch?: { state?: unknown };
      messages?: { state?: unknown };
    } | null;
    // 登録簿の監視が止まっても、伝言の知らせは続く。前の版の `attach` は `messages` を書かない。
    const watch = status?.messages ?? status?.watch;
    return (
      typeof status?.provider === "string" &&
      Object.hasOwn(IDLE_SCREEN_PATTERNS, status.provider) &&
      watch?.state === "running" &&
      isWithin(status.updated_at, now, ATTACH_FRESH_MS)
    );
  } catch {
    // 状態のファイルが無いか読めなければ、`attach` は動いていないものとみなす。
    return false;
  }
}

/** `label` は伝言の `to` の値、`location` はその project の置き場。 */
export function recipientState(
  inbox: string,
  label: string,
  location: CoordinatorLocation,
  now: Date,
): RecipientState {
  if (isAttached(location, now)) return "attached";
  const seen = readInboxSeen(inbox, label);
  return seen.state === "ok" && isWithin(seen.value.seen_at, now, SEEN_RECENT_MS)
    ? "recent"
    : "absent";
}
