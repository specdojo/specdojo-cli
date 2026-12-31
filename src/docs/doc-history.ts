import { execFileSync } from "node:child_process";
import { hasRegisterEventTrailer } from "../register/commit-message.js";
import { gitEnvironment } from "../shared/git-environment.js";

export interface DocHistoryEntry {
  commit: string;
  date: string;
  subject: string;
  /** commit の文の `Refs:` から拾った登録簿の項目 ID（例 `PJR-TTVM`）。 */
  refs: string[];
  /** その commit の時点での文書のパス。名前の変更をたどった結果、現在と異なることがある。 */
  path: string;
  /** その commit で名前を変えた場合の変更前のパス。 */
  renamedFrom?: string;
}

export interface DocHistoryOptions {
  /** 登録簿の記帳の commit も含める。既定は除く。 */
  includeRegister?: boolean;
  /** 出す件数の上限。 */
  limit?: number;
}

const RECORD_SEPARATOR = "\u001e";
const FIELD_SEPARATOR = "\u001f";

// 登録簿の記帳の commit: 状態遷移（start / review / close など）、応答の公開、専用ブランチからの merge。
// 成果物そのものを変える commit（`exec(register PJR-XXXX): <項目名>`）は記帳に含めない。
const REGISTER_BOOKKEEPING_SUBJECT =
  /^(?:[a-z]+\((?:register|prj-[0-9]+)(?: [A-Za-z0-9-]+)?\): (?:start|review|close|reopen|block|unblock|cancel|note|smoke|publish|merge)\b|chore\(register\)|exec\(register\): |Merge .*register)/;

export function isRegisterBookkeepingSubject(subject: string): boolean {
  return REGISTER_BOOKKEEPING_SUBJECT.test(subject);
}

/**
 * 記帳の commit かを、題名（以前の形）か本文の `Register-Event:` の行（PJR-797D 以降の形）で見分ける。
 * 以降の形の題名は起きたことを書く文で、題名だけでは見分けられない。
 */
export function isRegisterBookkeepingCommit(subject: string, body: string): boolean {
  return isRegisterBookkeepingSubject(subject) || hasRegisterEventTrailer(body);
}

/**
 * commit の文の `Refs:` 行から登録簿の項目 ID を重複なく拾う。文書の変更の記録なので、別の project や
 * リポジトリの項目も拾い、修飾（`<リポジトリの値>/<project-id>:`）は外す。
 */
export function extractRefs(body: string): string[] {
  const ids: string[] = [];
  for (const line of body.split(/\r?\n/)) {
    const match = /^Refs:\s*(.+)$/i.exec(line.trim());
    if (!match?.[1]) continue;
    for (const ref of match[1].matchAll(/\b(?:[A-Za-z0-9-]+:)?(PJR-[A-Z0-9]+)\b/g)) {
      const id = ref[1];
      if (id && !ids.includes(id)) ids.push(id);
    }
  }
  return ids;
}

/** `git log --follow --name-status` の 1 件分の tail から、その時点のパスと変更前のパスを読む。 */
function parseNameStatus(
  tail: string,
  fallbackPath: string,
): { path: string; renamedFrom?: string } {
  for (const line of tail.split(/\r?\n/)) {
    const columns = line.split("\t");
    const status = columns[0] ?? "";
    if (status.startsWith("R") && columns[1] && columns[2]) {
      return { path: columns[2], renamedFrom: columns[1] };
    }
    if (status && columns[1]) return { path: columns[1] };
  }
  return { path: fallbackPath };
}

export function parseDocHistory(raw: string, currentPath: string): DocHistoryEntry[] {
  const entries: DocHistoryEntry[] = [];
  for (const record of raw.split(RECORD_SEPARATOR)) {
    if (!record.trim()) continue;
    const [commit, date, subject, body, tail] = record.replace(/^\n+/, "").split(FIELD_SEPARATOR);
    if (!commit || !date || subject === undefined) continue;
    const location = parseNameStatus(tail ?? "", currentPath);
    const entry: DocHistoryEntry = {
      commit,
      date,
      subject,
      refs: extractRefs(body ?? ""),
      ...location,
    };
    if (isRegisterBookkeepingCommit(subject, body ?? "")) BOOKKEEPING_ENTRIES.add(entry);
    entries.push(entry);
  }
  return entries;
}

// 記帳の commit と分かった履歴の行。出力の形（DocHistoryEntry）を変えずに、絞り込みにだけ使う。
const BOOKKEEPING_ENTRIES = new WeakSet<DocHistoryEntry>();

export function collectDocHistory(
  repoRoot: string,
  docPath: string,
  options: DocHistoryOptions = {},
): DocHistoryEntry[] {
  const raw = execFileSync(
    "git",
    [
      "log",
      "--follow",
      "-M",
      "--name-status",
      `--format=${RECORD_SEPARATOR}%H${FIELD_SEPARATOR}%aI${FIELD_SEPARATOR}%s${FIELD_SEPARATOR}%b${FIELD_SEPARATOR}`,
      "--",
      docPath,
    ],
    {
      cwd: repoRoot,
      env: gitEnvironment(),
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    },
  );
  let entries = parseDocHistory(raw, docPath);
  if (!options.includeRegister) {
    entries = entries.filter((entry) => !BOOKKEEPING_ENTRIES.has(entry));
  }
  if (options.limit !== undefined) entries = entries.slice(0, options.limit);
  return entries;
}

export function formatDocHistory(
  docId: string,
  docPath: string,
  entries: DocHistoryEntry[],
): string {
  const lines = [`# ${docId} (${docPath})`];
  if (entries.length === 0) lines.push("(no history)");
  for (const entry of entries) {
    const refs = entry.refs.length > 0 ? `  [${entry.refs.join(", ")}]` : "";
    lines.push(`${entry.date.slice(0, 10)}  ${entry.commit.slice(0, 10)}  ${entry.subject}${refs}`);
    if (entry.renamedFrom) lines.push(`    renamed: ${entry.renamedFrom} -> ${entry.path}`);
  }
  return lines.join("\n") + "\n";
}
