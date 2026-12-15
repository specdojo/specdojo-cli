// register の変化のカーソル（PJR-R9MT）。`register changes` が読んだ位置を、Git の共通ディレクトリの
// 下（`<git-common-dir>/specdojo/register-changes/<project_id>.json`）に置く。worktree をまたいで 1 つで、
// commit されず、保護された `.specdojo/` を書かない。`register changes`（`changes.ts`）と、自分の
// commit を既読にする `register` のコマンドの両方が使うため、登録簿の読み取りの部品に依存しない。
// 設計は specdojo:coordinator-orchestrator-guide の「register の変化の通知」の「検知」。
import { existsSync, readFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { gitOutput, gitResult } from "../shared/git.js";
import { atomicWriteFile } from "./core.js";
import { displayIdFromRegisterEventFilename, readRegisterEventsFromContent } from "./events.js";

/** ラッパーが `register` のコマンドへカーソルの置き場（ファイルのパス）を渡す環境変数。 */
export const REGISTER_CHANGES_CURSOR_ENV = "SPECDOJO_REGISTER_CHANGES_CURSOR";

/** 既読にした event の ID を持つ上限。古いものから捨てる。 */
export const REGISTER_CHANGES_ACK_LIMIT = 1000;

export type RegisterChangesCursorProject = {
  label: string;
  project_id: string;
  repository: string;
  /** 同じリポジトリかを比べる鍵（主の作業ツリーの実パス）。 */
  repository_key: string;
  /** ref ごとの読んだ commit。 */
  refs: { ref: string; commit: string }[];
  /** 項目ごとの読んだ event の数。 */
  items: Record<string, number>;
  /** 読んだときに受信箱に載っていた項目。 */
  inbox: string[];
};

export type RegisterChangesCursor = {
  v: 1;
  project_id: string;
  updated_at: string;
  projects: RegisterChangesCursorProject[];
  /** 自分が commit した、まだ数えていない event の ID（数えずに既読にする）。 */
  acked_event_ids: string[];
};

export function registerChangesCursorPath(repoRoot: string, projectId: string): string {
  const common = gitOutput(repoRoot, ["rev-parse", "--git-common-dir"]).trim();
  return join(resolve(repoRoot, common), "specdojo", "register-changes", `${projectId}.json`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function emptyCursor(projectId: string): RegisterChangesCursor {
  return { v: 1, project_id: projectId, updated_at: "", projects: [], acked_event_ids: [] };
}

/** カーソルを読む。無ければ null。形が壊れていれば理由つきで投げる。 */
export function readRegisterChangesCursor(path: string): RegisterChangesCursor | null {
  if (!existsSync(path)) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    throw new Error(
      `${path}: invalid register changes cursor: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (
    !isRecord(parsed) ||
    parsed.v !== 1 ||
    typeof parsed.project_id !== "string" ||
    !Array.isArray(parsed.projects) ||
    !Array.isArray(parsed.acked_event_ids)
  ) {
    throw new Error(`${path}: invalid register changes cursor: unexpected shape`);
  }
  return {
    v: 1,
    project_id: parsed.project_id,
    updated_at: typeof parsed.updated_at === "string" ? parsed.updated_at : "",
    projects: parsed.projects as RegisterChangesCursorProject[],
    acked_event_ids: (parsed.acked_event_ids as unknown[]).filter(
      (id): id is string => typeof id === "string",
    ),
  };
}

export function writeRegisterChangesCursor(path: string, cursor: RegisterChangesCursor): void {
  atomicWriteFile(path, `${JSON.stringify(cursor, null, 2)}\n`);
}

/**
 * `eventIds` を既読としてカーソルへ足す。カーソルがまだ無ければ、項目の位置を持たないカーソルを作る
 * （次の `register changes` はその project を初回として読み、変化を数えない）。
 */
export function ackRegisterEventIds(path: string, eventIds: readonly string[]): void {
  if (eventIds.length === 0) return;
  const cursor = readRegisterChangesCursor(path) ?? emptyCursor(basename(path, ".json"));
  const acked = [...cursor.acked_event_ids];
  for (const id of eventIds) if (!acked.includes(id)) acked.push(id);
  writeRegisterChangesCursor(path, {
    ...cursor,
    acked_event_ids: acked.slice(-REGISTER_CHANGES_ACK_LIMIT),
  });
}

function eventIdsAt(repoRoot: string, rev: string, path: string): string[] {
  const result = gitResult(repoRoot, ["show", `${rev}:${path}`]);
  if (result.status !== 0 || typeof result.stdout !== "string") return [];
  try {
    return readRegisterEventsFromContent(result.stdout, `${rev}:${path}`).map((event) => event.id);
  } catch {
    return [];
  }
}

/** HEAD の commit が event のファイル（`events/pjr-xxxx.yaml`）へ足した event の ID。 */
export function eventIdsAddedByHead(repoRoot: string, paths: readonly string[]): string[] {
  const ids: string[] = [];
  for (const path of paths) {
    const normalized = path.replaceAll("\\", "/");
    const parts = normalized.split("/");
    if (parts.at(-2) !== "events" || !displayIdFromRegisterEventFilename(parts.at(-1) ?? "")) {
      continue;
    }
    const before = new Set(eventIdsAt(repoRoot, "HEAD^", normalized));
    for (const id of eventIdsAt(repoRoot, "HEAD", normalized)) {
      if (!before.has(id)) ids.push(id);
    }
  }
  return ids;
}

/**
 * ラッパーの中で起動された `register` のコマンドが、commit した自分の event を既読にする。
 * 環境変数が無ければ何もしない。既読の記録に失敗しても commit は済んでいるため、警告だけを出す。
 */
export function ackCommittedRegisterEvents(
  repoRoot: string,
  committedPaths: readonly string[],
  env: NodeJS.ProcessEnv = process.env,
): void {
  const path = env[REGISTER_CHANGES_CURSOR_ENV]?.trim();
  if (!path) return;
  try {
    ackRegisterEventIds(path, eventIdsAddedByHead(repoRoot, committedPaths));
  } catch (error) {
    process.stderr.write(
      `WARN: could not mark own register events as read in ${path}: ${
        error instanceof Error ? error.message : String(error)
      }\n`,
    );
  }
}
