// 登録項目（PJR-XXXX）の変更履歴を項目別の event ファイルから再構成する。event 導入前または
// 未移行の期間だけ Git 差分を読み、event の開始時刻より前の legacy 履歴として統合する。
//
// 比較対象は生成される登録項目一覧の列（ステータス・タイトル・説明・分類・優先度・担当・
// 登録日・期限・完了日・結論）に、待機時のブロック理由と approach / targets /
// derived_from を加える。
// 一覧に表示しない構造化フィールドも、個票の更新履歴として監査できるよう比較対象にする。

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { displayIdFromTicketFilename, isPlaceholderCell } from "./item.js";
import { gitOutput, gitResult } from "../shared/git.js";
import { DEFAULT_REGISTER_DATE_TIMEZONE } from "../shared/specdojo-config.js";
import {
  REGISTER_EVENT_FIELDS,
  REGISTER_EVENTS_DIRNAME,
  displayIdFromRegisterEventFilename,
  readRegisterEventsFromContent,
  registerEventFieldValues,
  type RegisterEventV1,
} from "./events.js";

// ================================
// Types & Constants
// ================================

export type RegisterCommitFileChange = {
  // git の name-status 文字（A / M / D / R100 など）。
  status: string;
  path: string;
  // rename（R）の場合のみ、変更前のパス。
  oldPath?: string;
};

export type RegisterCommitEntry = {
  commit: string;
  date: string;
  author: string;
  subject: string;
  files: RegisterCommitFileChange[];
};

export type RegisterHistoryEventKind = "added" | "updated" | "removed";

export type RegisterHistoryChange = {
  field: string;
  from: string;
  to: string;
};

export type RegisterHistoryEvent = {
  id: string;
  commit: string;
  date: string;
  author: string;
  subject: string;
  kind: RegisterHistoryEventKind;
  file: string;
  changes: RegisterHistoryChange[];
  source?: "event" | "git";
  action?: string;
  event_id?: string;
  sequence?: number;
};

// 比較する項目と出力順。登録項目一覧の列順（ID と個票リンクを除く）に合わせる。
export const REGISTER_HISTORY_FIELDS = REGISTER_EVENT_FIELDS;

export type RegisterHistoryField = (typeof REGISTER_HISTORY_FIELDS)[number];

// git log の1コミット分の区切り（レコード分離子）とヘッダー項目の区切り（単位分離子）。
// コミットメッセージ本文には現れない制御文字を使い、subject にタブや `|` があっても壊れない。
const RECORD_SEPARATOR = "\u001e";
const UNIT_SEPARATOR = "\u001f";
const LOG_PRETTY_FORMAT = `format:${RECORD_SEPARATOR}%H${UNIT_SEPARATOR}%ad${UNIT_SEPARATOR}%an${UNIT_SEPARATOR}%s`;

// `--status-only` で残すフィールド。状態遷移そのものと、遷移に伴って記録される値に限る。
const STATUS_ONLY_FIELDS = new Set([
  "id",
  "status",
  "type",
  "completed",
  "conclusion",
  "block_reason",
]);

// 値なしを表す表示文字列。frontmatter のキー省略と、一覧のプレースホルダの両方を含む。
const EMPTY_VALUE = "(none)";

// テキスト出力で1つの値を表示する最大長。説明・結論は長文になりうるため省略する。
const MAX_VALUE_LENGTH = 60;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// ================================
// Parsing
// ================================

// `git log --name-status` の出力をコミット単位へ分解する。
export function parseRegisterLogOutput(output: string): RegisterCommitEntry[] {
  const entries: RegisterCommitEntry[] = [];

  for (const record of output.split(RECORD_SEPARATOR)) {
    if (record.trim() === "") continue;

    const lines = record.split(/\r?\n/);
    const header = lines[0]?.split(UNIT_SEPARATOR) ?? [];
    if (header.length < 4) continue;

    const files: RegisterCommitFileChange[] = [];
    for (const line of lines.slice(1)) {
      if (line.trim() === "") continue;
      const columns = line.split("\t");
      const status = columns[0]?.trim() ?? "";
      if (!status || columns.length < 2) continue;
      if (status.startsWith("R") || status.startsWith("C")) {
        if (columns.length < 3) continue;
        files.push({ status, path: columns[2], oldPath: columns[1] });
        continue;
      }
      files.push({ status, path: columns[1] });
    }

    entries.push({
      commit: header[0],
      date: header[1],
      author: header[2],
      subject: header.slice(3).join(UNIT_SEPARATOR),
      files,
    });
  }

  return entries;
}

// ================================
// Event Construction
// ================================

// 個票の内容から、比較対象フィールドの値を取り出す。個票として読めない内容は undefined。
// 登録日・完了日は保存された日時を表示タイムゾーンの暦日へ変換した値で比較する。
function kindFromStatus(status: string): RegisterHistoryEventKind {
  if (status.startsWith("A")) return "added";
  if (status.startsWith("D")) return "removed";
  return "updated";
}

function diffFieldValues(
  before: Record<RegisterHistoryField, string> | undefined,
  after: Record<RegisterHistoryField, string> | undefined,
): RegisterHistoryChange[] {
  const changes: RegisterHistoryChange[] = [];
  for (const field of REGISTER_HISTORY_FIELDS) {
    const from = before?.[field] ?? "";
    const to = after?.[field] ?? "";
    if (from === to) continue;
    changes.push({ field, from, to });
  }
  return changes;
}

// 個票以外のファイル（生成物・一覧・添付など）は台帳の項目変更ではないため除外する。
function registerItemIdForPath(path: string): string | undefined {
  if (path.includes("/generated/")) return undefined;
  return displayIdFromTicketFilename(basename(path));
}

// コミット列と「あるリビジョン時点のファイル内容を返す関数」から、項目単位の変更イベントを作る。
// 入力の順序（git log --reverse なら古い順）をそのまま保つ。
export function buildRegisterHistoryEvents(
  commits: readonly RegisterCommitEntry[],
  readAt: (revision: string, path: string) => string | undefined,
  options: { ids?: readonly string[]; statusOnly?: boolean; timeZone?: string } = {},
): RegisterHistoryEvent[] {
  const idFilter = options.ids && options.ids.length > 0 ? new Set(options.ids) : undefined;
  const timeZone = options.timeZone ?? DEFAULT_REGISTER_DATE_TIMEZONE;
  const events: RegisterHistoryEvent[] = [];

  for (const commit of commits) {
    const files = [...commit.files].sort((a, b) =>
      a.path === b.path ? 0 : a.path < b.path ? -1 : 1,
    );

    for (const file of files) {
      const id = registerItemIdForPath(file.path);
      if (!id) continue;
      if (idFilter && !idFilter.has(id)) continue;

      const kind = kindFromStatus(file.status);
      const sourcePath = file.oldPath ?? file.path;
      const before =
        kind === "added"
          ? undefined
          : registerEventFieldValues(
              readAt(`${commit.commit}^`, sourcePath),
              basename(sourcePath),
              timeZone,
            );
      const after =
        kind === "removed"
          ? undefined
          : registerEventFieldValues(
              readAt(commit.commit, file.path),
              basename(file.path),
              timeZone,
            );

      let changes = kind === "removed" ? [] : diffFieldValues(before, after);

      // renumber による ID 付け替えは、フィールド値が変わらないため rename から検出する。
      const oldId = file.oldPath ? registerItemIdForPath(file.oldPath) : undefined;
      if (oldId && oldId !== id) {
        changes.unshift({ field: "id", from: oldId, to: id });
      }

      if (kind === "updated" && changes.length === 0) continue;
      if (options.statusOnly) {
        if (kind === "updated" && !changes.some((change) => change.field === "status")) continue;
        // 状態遷移の監査に必要な項目だけへ絞る。説明・タイトルの推敲差分は落とす。
        changes = changes.filter((change) => STATUS_ONLY_FIELDS.has(change.field));
      }

      events.push({
        id,
        commit: commit.commit,
        date: commit.date,
        author: commit.author,
        subject: commit.subject,
        kind,
        file: file.path,
        changes,
      });
    }
  }

  return events;
}

// ================================
// Formatting
// ================================

function displayValue(value: string): string {
  const text = value.trim();
  if (text === "") return EMPTY_VALUE;
  if (text.length <= MAX_VALUE_LENGTH) return text;
  return `${text.slice(0, MAX_VALUE_LENGTH)}...`;
}

function formatChanges(event: RegisterHistoryEvent): string {
  if (event.kind === "removed") return "(register item file removed)";
  if (event.kind === "added") {
    // 起票時点で未定の項目（`-` / `_TODO_`）は、値が入った時点の updated で拾えるため出さない。
    const assignments = event.changes
      .filter((change) => !isPlaceholderCell(change.to))
      .map((change) => `${change.field}=${displayValue(change.to)}`);
    return assignments.length > 0 ? assignments.join(", ") : "(no fields)";
  }
  return event.changes
    .map((change) => `${change.field}: ${displayValue(change.from)} -> ${displayValue(change.to)}`)
    .join("; ");
}

// 監査時に上から読める1行1イベントの形へ整形する。
export function formatRegisterHistoryEvents(events: readonly RegisterHistoryEvent[]): string {
  return events
    .map((event) => {
      const commit =
        event.source === "event" ? event.commit.slice(4, 11) : event.commit.slice(0, 7);
      const kind = event.kind.padEnd(7);
      const suffix =
        event.source === "event"
          ? `${event.action ?? "update"} by ${event.author}: ${event.subject}`
          : event.subject;
      return `${event.date}  ${commit}  ${event.id}  ${kind}  ${formatChanges(event)}  # ${suffix}`;
    })
    .join("\n");
}

// ================================
// Git Collection
// ================================

export type RegisterHistoryQuery = {
  repoRoot: string;
  // リポジトリルートからの登録簿ディレクトリの相対パス（POSIX 区切り）。
  registerPathspec: string;
  since?: string;
  until?: string;
  limit?: number;
  ids?: readonly string[];
  statusOnly?: boolean;
  // 登録日・完了日を暦日へ変換する IANA タイムゾーン（run.register_date_timezone）。
  timeZone?: string;
};

export function assertHistoryDate(value: string, option: string): void {
  if (!DATE_RE.test(value)) {
    throw new Error(`Invalid ${option} date: "${value}". Must be YYYY-MM-DD`);
  }
}

function buildLogArgs(query: RegisterHistoryQuery): string[] {
  const args = [
    "log",
    "--reverse",
    "--no-merges",
    "--date=iso-strict",
    `--pretty=${LOG_PRETTY_FORMAT}`,
    "--name-status",
    "--find-renames",
  ];
  if (query.since) {
    assertHistoryDate(query.since, "--since");
    args.push(`--since=${query.since} 00:00:00`);
  }
  if (query.until) {
    assertHistoryDate(query.until, "--until");
    args.push(`--until=${query.until} 23:59:59`);
  }
  if (query.limit !== undefined) {
    if (!Number.isInteger(query.limit) || query.limit <= 0) {
      throw new Error(`Invalid --limit: "${query.limit}". Must be a positive integer`);
    }
    args.push(`--max-count=${query.limit}`);
  }
  args.push("--", query.registerPathspec);
  return args;
}

function storedEventToHistory(
  id: string,
  file: string,
  event: RegisterEventV1,
  sequence: number,
  options: { statusOnly?: boolean },
): RegisterHistoryEvent | undefined {
  const kind: RegisterHistoryEventKind = event.action === "add" ? "added" : "updated";
  let changes = event.changes.map((change) => ({ ...change }));
  if (options.statusOnly) {
    if (kind === "updated" && !changes.some((change) => change.field === "status")) {
      return undefined;
    }
    changes = changes.filter((change) => STATUS_ONLY_FIELDS.has(change.field));
  }
  return {
    id,
    commit: `evt:${event.id}`,
    date: event.ts,
    author: event.actor,
    subject: event.reason,
    kind,
    file,
    changes,
    source: "event",
    action: event.action,
    event_id: event.id,
    sequence,
  };
}

function collectStoredRegisterHistoryEvents(query: RegisterHistoryQuery): {
  events: RegisterHistoryEvent[];
  firstEventById: Map<string, string>;
} {
  const registerDir = join(query.repoRoot, query.registerPathspec);
  if (!existsSync(registerDir)) return { events: [], firstEventById: new Map() };
  const idFilter = query.ids && query.ids.length > 0 ? new Set(query.ids) : undefined;
  const events: RegisterHistoryEvent[] = [];
  const firstEventById = new Map<string, string>();
  const eventsDir = join(registerDir, REGISTER_EVENTS_DIRNAME);
  if (!existsSync(eventsDir)) return { events: [], firstEventById: new Map() };
  const entries = readdirSync(eventsDir, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const id = displayIdFromRegisterEventFilename(entry.name);
    if (!id || (idFilter && !idFilter.has(id))) continue;
    const content = readFileSync(join(eventsDir, entry.name), "utf8");
    const stored = readRegisterEventsFromContent(content, join(eventsDir, entry.name));
    if (stored.length === 0) continue;
    firstEventById.set(id, stored[0].ts);
    for (const [sequence, event] of stored.entries()) {
      const date = event.ts.slice(0, 10);
      if (query.since && date < query.since) continue;
      if (query.until && date > query.until) continue;
      const history = storedEventToHistory(
        id,
        `${query.registerPathspec}/${REGISTER_EVENTS_DIRNAME}/${entry.name}`,
        event,
        sequence,
        { statusOnly: query.statusOnly },
      );
      if (history) events.push(history);
    }
  }
  return { events, firstEventById };
}

// 指定リビジョン時点のファイル内容を返す。そのリビジョンに存在しない場合は undefined。
function readFileAtRevision(repoRoot: string, revision: string, path: string): string | undefined {
  const result = gitResult(repoRoot, ["show", `${revision}:${path}`]);
  if (result.status !== 0) return undefined;
  return typeof result.stdout === "string" ? result.stdout : undefined;
}

// git 履歴から登録項目の変更イベントを古い順に集める。
export function collectRegisterHistoryEvents(query: RegisterHistoryQuery): RegisterHistoryEvent[] {
  if (query.since) assertHistoryDate(query.since, "--since");
  if (query.until) assertHistoryDate(query.until, "--until");
  const stored = collectStoredRegisterHistoryEvents(query);
  let gitEvents: RegisterHistoryEvent[] = [];
  try {
    const output = gitOutput(query.repoRoot, buildLogArgs(query));
    const commits = parseRegisterLogOutput(output).map((commit) => ({
      ...commit,
      date: commit.date.includes("T")
        ? new Date(commit.date).toISOString().replace(/\.000Z$/, "Z")
        : commit.date,
    }));
    gitEvents = buildRegisterHistoryEvents(
      commits,
      (revision, path) => readFileAtRevision(query.repoRoot, revision, path),
      { ids: query.ids, statusOnly: query.statusOnly, timeZone: query.timeZone },
    ).filter((event) => {
      const cutoff = stored.firstEventById.get(event.id);
      return cutoff === undefined || event.date < cutoff;
    });
  } catch (error) {
    if (stored.events.length === 0) throw error;
  }
  return [...gitEvents, ...stored.events].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    if (a.id !== b.id) return a.id < b.id ? -1 : 1;
    if (a.source === "event" && b.source === "event") {
      return (a.sequence ?? 0) - (b.sequence ?? 0);
    }
    return a.commit < b.commit ? -1 : a.commit > b.commit ? 1 : 0;
  });
}
