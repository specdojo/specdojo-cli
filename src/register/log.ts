// `register log`（PJR-TWKF）の部品。登録項目ごとに 1 行で「いつ・何が・どう変わったか」を作る。
//
// 記帳の commit かどうかは題名でなく変えたパスで決める（登録簿と実行記録だけを変えた commit が記帳）。
// 項目との対応は `Refs:`、merge が取り込んだ範囲、個票・実行記録のパス、題名の順に見る。題名の形や
// commit のまとめ方が変わっても読めるようにするため。項目の値と状態の変化は、Git の refs にある個票と
// event から読む。書き込みはしない。

import { spawnSync } from "node:child_process";
import { posix } from "node:path";
import {
  ownRepositoryCheck,
  unknownRepository,
  type OwnRepositoryCheck,
} from "../shared/commit-refs.js";
import { gitEnvironment, gitOutput, GIT_OUTPUT_MAX_BUFFER } from "../shared/git.js";
import { assertGitNotRefused } from "../shared/git-pointer.js";
import { registerChangeKindOfEvent, renderRegisterTable } from "./changes.js";
import { registerDateFromTimestamp } from "./date.js";
import {
  displayIdFromRegisterEventFilename,
  REGISTER_EVENTS_DIRNAME,
  type RegisterEventV1,
} from "./events.js";
import { displayIdFromTicketFilename, isPlaceholderCell, type PjrItem } from "./item.js";
import { openRegisterRefs } from "./ref-snapshot.js";

/** `repos[].name` では使えない予約名（specdojo-config.ts）なので、宣言したリポジトリと重ならない。 */
export const PROJECT_REPO_NAME = "project";

export type RegisterLogCommit = { repo: string; commit: string; date: string; subject: string };

export type RegisterLogItem = {
  /** 期間内で最後に状態か成果物が変わった日（登録簿のタイムゾーンの暦日）。 */
  date: string;
  /** 同じ時点の UTC の日時。 */
  changed_at: string;
  id: string;
  type: string;
  status: string;
  title: string;
  conclusion: string | null;
  /** 成果物を変えた commit（古い順）。記帳だけの commit と merge は含めない。 */
  commits: RegisterLogCommit[];
};

export type RegisterLogRepository = {
  repo: string;
  status: "read" | "unreadable";
  ref?: string;
  commit?: string;
  reason?: string;
};

export type RegisterLogResult = {
  project: string;
  since: string;
  until: string | null;
  statuses: string[] | null;
  repositories: RegisterLogRepository[];
  counts: {
    items: number;
    unregistered: number;
    /** 期間内にあり、一覧から除いた commit の件数。 */
    excluded: { bookkeeping: number; merges: number; other_projects: number };
  };
  items: RegisterLogItem[];
  unregistered: RegisterLogCommit[];
};

export type RegisterLogRepoSource = { repo: string; repoRoot: string; ref: string };

export type RegisterLogQuery = {
  projectId: string;
  repoRoot: string;
  /** 登録簿を載せた refs（統合ブランチと sync のブランチ）。 */
  registerRefs: readonly string[];
  registerPath: string;
  /** 記帳とみなすディレクトリ（同じリポジトリの全 project の登録簿と実行記録）。 */
  bookkeepingPaths: readonly string[];
  executionPath?: string;
  project: RegisterLogRepoSource;
  products: readonly RegisterLogRepoSource[];
  since: string;
  until?: string;
  statuses?: readonly string[];
  limit: number;
  timeZone: string;
};

// ================================
// Commits
// ================================

export type LogCommit = {
  commit: string;
  parents: string[];
  /** UTC・秒精度の commit 日時。 */
  date: string;
  subject: string;
  body: string;
};

const RECORD = "\u001e";
const FIELD = "\u001f";

/** `parseLogCommits` が読む `git log --format` の形。 */
export const LOG_COMMIT_FORMAT = `${RECORD}%H${FIELD}%P${FIELD}%cI${FIELD}%s${FIELD}%b${FIELD}`;

export function parseLogCommits(output: string): LogCommit[] {
  const commits: LogCommit[] = [];
  for (const record of output.split(RECORD)) {
    const [commit, parents, date, subject, body] = record.split(FIELD);
    if (!commit || !date || subject === undefined) continue;
    commits.push({
      commit,
      parents: parents ? parents.split(" ") : [],
      date: new Date(date).toISOString().replace(/\.\d{3}Z$/, "Z"),
      subject,
      body: body ?? "",
    });
  }
  return commits;
}

function readLogCommits(source: RegisterLogRepoSource): LogCommit[] {
  return parseLogCommits(
    gitOutput(source.repoRoot, ["log", `--format=${LOG_COMMIT_FORMAT}`, source.ref, "--"]),
  );
}

/**
 * commit ごとの変えたパス。merge は、どの親とも違うファイルだけになる（中身を持つ merge は残り、
 * 取り込むだけの merge は空になる）。
 */
function readChangedPaths(repoRoot: string, commits: readonly string[]): Map<string, string[]> {
  const paths = new Map<string, string[]>();
  if (commits.length === 0) return paths;
  assertGitNotRefused(repoRoot);
  const result = spawnSync(
    "git",
    [
      "-c",
      "core.quotePath=false",
      "-C",
      repoRoot,
      "diff-tree",
      "--stdin",
      "--root",
      "-r",
      "-c",
      "--name-only",
      `--pretty=format:${RECORD}%H`,
    ],
    {
      cwd: repoRoot,
      env: gitEnvironment(),
      input: `${commits.join("\n")}\n`,
      encoding: "utf8",
      maxBuffer: GIT_OUTPUT_MAX_BUFFER,
    },
  );
  if (result.status !== 0 || result.error) {
    throw new Error(
      `git diff-tree failed in ${repoRoot}: ${result.error?.message ?? result.stderr.trim()}`,
    );
  }
  for (const record of result.stdout.split(RECORD)) {
    const [commit, ...files] = record.split("\n").filter((line) => line !== "");
    if (commit) paths.set(commit, files);
  }
  return paths;
}

export type LogCommitRefs = { own: string[]; other: boolean };

/**
 * 本文の `Refs:` 行を読む。別の project を指す ID と、自分のものと分からないリポジトリの値が付いた ID は
 * `other` に畳む。
 */
export function commitRefs(
  body: string,
  projectId: string,
  isOwnRepository: OwnRepositoryCheck = unknownRepository,
): LogCommitRefs {
  const own = new Set<string>();
  let other = false;
  for (const line of body.split(/\r?\n/)) {
    const value = /^\s*Refs:\s*(.+)$/i.exec(line)?.[1];
    if (!value) continue;
    for (const [, repository, project, id] of value.matchAll(
      /(?:(?:(?<![0-9A-Za-z])([0-9A-Za-z]{6})\/)?([A-Za-z0-9][A-Za-z0-9-]*):)?\b(PJR-[0-9A-Z]{4})\b/g,
    )) {
      if (project !== undefined && project !== projectId) other = true;
      else if (repository !== undefined && !isOwnRepository(repository)) other = true;
      else own.add(id);
    }
  }
  return { own: [...own], other };
}

// 1 つの merge が取り込む側でさかのぼる commit の上限。実行のブランチは数件なので十分に余る。
const MERGE_SIDE_LIMIT = 200;

/**
 * merge が取り込んだ側の commit（merge を除く）。第 1 親の系列と分かれた所までを返し、分かれた所が
 * 見つからなければ空にする（関係のない commit を項目に結び付けないため）。
 */
export function mergedSideCommits(
  merge: LogCommit,
  byHash: ReadonlyMap<string, LogCommit>,
): string[] {
  const side: LogCommit[] = [];
  const position = new Map<string, number>();
  for (let hash = merge.parents[1]; hash && side.length < MERGE_SIDE_LIMIT;) {
    const commit = byHash.get(hash);
    if (!commit) break;
    position.set(hash, side.length);
    side.push(commit);
    hash = commit.parents[0];
  }
  for (let hash = merge.parents[0]; hash; hash = byHash.get(hash)?.parents[0] ?? "") {
    const end = position.get(hash);
    if (end === undefined) continue;
    return side
      .slice(0, end)
      .filter((commit) => commit.parents.length < 2)
      .map((commit) => commit.commit);
  }
  return [];
}

export function isUnder(path: string, directory: string): boolean {
  return path.startsWith(`${directory}/`);
}

export function normalizeRepoPath(path: string): string {
  return posix.normalize(path.replaceAll("\\", "/")).replace(/^\/+|\/+$/g, "");
}

/** 個票・event・register の実行記録のパスが指す項目の ID。 */
export function itemIdsFromPaths(
  paths: readonly string[],
  registerPath: string,
  executionPath: string | undefined,
): string[] {
  const ids = new Set<string>();
  const runs = executionPath ? `${executionPath}/runs/register` : undefined;
  for (const path of paths) {
    if (runs && isUnder(path, runs)) {
      const id = path.slice(runs.length + 1).split("/")[0];
      if (/^PJR-[0-9A-Z]{4}$/.test(id)) ids.add(id);
      continue;
    }
    const directory = posix.dirname(path);
    const name = posix.basename(path);
    const id =
      directory === registerPath
        ? displayIdFromTicketFilename(name)
        : directory === `${registerPath}/${REGISTER_EVENTS_DIRNAME}`
          ? displayIdFromRegisterEventFilename(name)
          : undefined;
    if (id) ids.add(id);
  }
  return [...ids];
}

function single(ids: Iterable<string>): string[] {
  const unique = [...new Set(ids)];
  return unique.length === 1 ? unique : [];
}

type AttributedRepo = {
  source: RegisterLogRepoSource;
  commits: LogCommit[];
  byHash: Map<string, LogCommit>;
  /** commit → 項目の ID。どの項目にも結び付かなければ無い。 */
  items: Map<string, string[]>;
  otherProject: Set<string>;
  /** 項目に結び付いた merge が取り込んだ commit。 */
  sides: Map<string, string[]>;
};

/** 変えたパスを読まずに分かる対応（`Refs:` と merge の範囲）を付ける。 */
export function attributeByRefs(
  source: RegisterLogRepoSource,
  commits: LogCommit[],
  projectId: string,
  resolveId: (id: string) => string | undefined,
  isOwnRepository?: OwnRepositoryCheck,
): AttributedRepo {
  const byHash = new Map(commits.map((commit) => [commit.commit, commit]));
  const items = new Map<string, string[]>();
  const otherProject = new Set<string>();
  const sides = new Map<string, string[]>();
  const known = (ids: readonly string[]): string[] => [
    ...new Set(ids.flatMap((id) => resolveId(id) ?? [])),
  ];
  for (const commit of commits) {
    const refs = commitRefs(commit.body, projectId, isOwnRepository);
    const own = known(refs.own);
    if (own.length > 0) items.set(commit.commit, own);
    else if (refs.other) otherProject.add(commit.commit);
  }
  for (const merge of commits) {
    if (merge.parents.length < 2) continue;
    const own = items.get(merge.commit);
    const other = otherProject.has(merge.commit);
    // 複数の項目をまとめた merge では、どの commit がどの項目のものか決められない。
    if (own?.length !== 1 && !other) continue;
    const side = mergedSideCommits(merge, byHash);
    sides.set(merge.commit, side);
    for (const hash of side) {
      if (items.has(hash) || otherProject.has(hash)) continue;
      if (own) items.set(hash, own);
      else otherProject.add(hash);
    }
  }
  return { source, commits, byHash, items, otherProject, sides };
}

function attributeBySubject(
  repo: AttributedRepo,
  commit: LogCommit,
  resolveId: (id: string) => string | undefined,
): void {
  if (repo.items.has(commit.commit) || repo.otherProject.has(commit.commit)) return;
  const ids = [...commit.subject.matchAll(/\bPJR-[0-9A-Z]{4}\b/g)].flatMap(
    ([id]) => resolveId(id) ?? [],
  );
  const id = single(ids);
  if (id.length > 0) repo.items.set(commit.commit, id);
}

// ================================
// Items
// ================================

/** 起票と状態の変化の日時（UTC）。event の無い古い個票は、起票と完了の日時で代える。 */
export function itemStateTimes(
  item: Pick<PjrItem, "registeredAt" | "completedAt">,
  events: readonly RegisterEventV1[],
): string[] {
  if (events.length > 0) {
    return events.filter((event) => registerChangeKindOfEvent(event)).map((event) => event.ts);
  }
  return [item.registeredAt, item.completedAt].filter(
    (value) => !isPlaceholderCell(value) && !Number.isNaN(Date.parse(value)),
  );
}

/** event に残る ID の付け替え（古い ID → 今の ID）。 */
function renumberedIds(
  items: readonly { id: string; events: readonly RegisterEventV1[] }[],
): Map<string, string> {
  const aliases = new Map<string, string>();
  for (const { id, events } of items) {
    for (const event of events) {
      for (const change of event.changes) {
        if (change.field === "id" && change.from && change.from !== id)
          aliases.set(change.from, id);
      }
    }
  }
  return aliases;
}

function shiftDate(date: string, days: number): string {
  const shifted = new Date(`${date}T00:00:00Z`);
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted.toISOString().slice(0, 10);
}

/** 期間の初めより後の commit が触れた項目。event の日時は commit より前なので、期間内の項目を漏らさない。 */
function recentlyRecordedIds(query: RegisterLogQuery): string[] {
  const output = gitOutput(query.repoRoot, [
    "-c",
    "core.quotePath=false",
    "log",
    "--no-merges",
    "--name-only",
    "--format=",
    // タイムゾーンの差と端末の時計のずれの分だけ広く読み、期間は event の日時で決める。
    `--since=${shiftDate(query.since, -2)}T00:00:00Z`,
    ...query.registerRefs,
    "--",
    query.registerPath,
  ]);
  return itemIdsFromPaths([...new Set(output.split("\n"))], query.registerPath, undefined);
}

// ================================
// Collection
// ================================

export function collectRegisterLog(query: RegisterLogQuery): RegisterLogResult {
  const { registerPath, executionPath, projectId } = query;
  const dates = new Map<string, string>();
  const dateOf = (timestamp: string): string => {
    // 暦日の変換（Intl）は 1 件ずつだと重いため、同じ 15 分の区切りは使い回す。UTC との差は 15 分単位。
    const key = String(Math.floor(Date.parse(timestamp) / 900_000));
    const cached = dates.get(key);
    if (cached !== undefined) return cached;
    const date = registerDateFromTimestamp(timestamp, query.timeZone);
    dates.set(key, date);
    return date;
  };
  const inRange = (timestamp: string): boolean => {
    const date = dateOf(timestamp);
    return date >= query.since && (query.until === undefined || date <= query.until);
  };

  const register = openRegisterRefs(query.repoRoot, query.registerRefs, registerPath);
  const items = new Map(
    register.read(new Set(recentlyRecordedIds(query))).map((entry) => [entry.id, entry]),
  );
  const aliases = renumberedIds([...items.values()]);
  const resolveId = (id: string): string | undefined =>
    register.ids.has(id) ? id : aliases.get(id);

  const isOwnRepository = ownRepositoryCheck(query.repoRoot);
  const repositories: RegisterLogRepository[] = [];
  const load = (source: RegisterLogRepoSource): AttributedRepo => {
    const commits = readLogCommits(source);
    repositories.push({
      repo: source.repo,
      status: "read",
      ref: source.ref,
      commit: commits[0]?.commit,
    });
    return attributeByRefs(source, commits, projectId, resolveId, isOwnRepository);
  };
  const project = load(query.project);
  const products = query.products.flatMap((source) => {
    try {
      return [load(source)];
    } catch (error) {
      repositories.push({
        repo: source.repo,
        status: "unreadable",
        reason: error instanceof Error ? error.message : String(error),
      });
      return [];
    }
  });

  // プロジェクトのリポジトリだけは、記帳かどうかを変えたパスで分ける。
  const paths = new Map<string, string[]>();
  const loadPaths = (commits: readonly LogCommit[]): void => {
    const missing = commits.map((commit) => commit.commit).filter((hash) => !paths.has(hash));
    for (const [hash, files] of readChangedPaths(query.repoRoot, missing)) paths.set(hash, files);
  };
  const changesContent = (hash: string): boolean =>
    (paths.get(hash) ?? []).some(
      (path) => !query.bookkeepingPaths.some((directory) => isUnder(path, directory)),
    );

  const projectInRange = project.commits.filter(
    (commit) => commit.parents.length < 2 && inRange(commit.date),
  );
  loadPaths(projectInRange);
  for (const commit of projectInRange) {
    if (project.items.has(commit.commit) || project.otherProject.has(commit.commit)) continue;
    const id = single(
      itemIdsFromPaths(paths.get(commit.commit) ?? [], registerPath, executionPath).flatMap(
        (found) => resolveId(found) ?? [],
      ),
    );
    if (id.length > 0) project.items.set(commit.commit, id);
  }
  const repos = [project, ...products];
  for (const repo of repos) {
    for (const commit of repo.commits) attributeBySubject(repo, commit, resolveId);
  }

  const commitsById = new Map<string, { repo: AttributedRepo; commit: LogCommit }[]>();
  for (const repo of repos) {
    for (const commit of repo.commits) {
      for (const id of repo.items.get(commit.commit) ?? []) {
        const list = commitsById.get(id) ?? [];
        list.push({ repo, commit });
        commitsById.set(id, list);
      }
    }
  }

  // 期間内に commit だけがある項目も一覧に載せるため、個票を読み足す。
  const active = new Set<string>();
  for (const [id, entries] of commitsById) {
    if (entries.some(({ commit }) => inRange(commit.date))) active.add(id);
  }
  const unread = new Set([...active].filter((id) => !items.has(id)));
  if (unread.size > 0) for (const entry of register.read(unread)) items.set(entry.id, entry);

  const stateTimes = new Map<string, string[]>();
  for (const [id, entry] of items) {
    const times = itemStateTimes(entry.item, entry.events).filter(inRange);
    stateTimes.set(id, times);
    if (times.length > 0) active.add(id);
  }
  const statuses = query.statuses ? new Set(query.statuses) : undefined;
  const selected = [...active].filter((id) => {
    const entry = items.get(id);
    return entry !== undefined && (!statuses || statuses.has(entry.item.status));
  });

  // 選んだ項目の commit は、期間より前のものも出す。結果の commit と merge を 1 件にまとめた形では、
  // 取り込んだ側に成果物の変更が無いので、merge 自身の変更を見る。
  const projectCommitsOf = (id: string): LogCommit[] =>
    (commitsById.get(id) ?? []).filter(({ repo }) => repo === project).map(({ commit }) => commit);
  const selectedCommits = selected.flatMap(projectCommitsOf);
  loadPaths(selectedCommits.filter((commit) => commit.parents.length < 2));
  loadPaths(
    selectedCommits.filter(
      (commit) =>
        commit.parents.length > 1 && !(project.sides.get(commit.commit) ?? []).some(changesContent),
    ),
  );
  const isChange = (repo: AttributedRepo, commit: LogCommit): boolean =>
    repo === project ? changesContent(commit.commit) : commit.parents.length < 2;

  const rows: RegisterLogItem[] = [];
  for (const id of selected) {
    const { item } = items.get(id)!;
    const changes = (commitsById.get(id) ?? []).filter(({ repo, commit }) =>
      isChange(repo, commit),
    );
    const times = [
      ...(stateTimes.get(id) ?? []),
      ...changes.map(({ commit }) => commit.date).filter(inRange),
    ].sort();
    const last = times.at(-1);
    // 期間内にあるのが記帳だけの項目（欄の書き換えなど）は載せない。
    if (last === undefined) continue;
    rows.push({
      date: dateOf(last),
      changed_at: last,
      id,
      type: item.type,
      status: item.status,
      title: item.title,
      conclusion: isPlaceholderCell(item.conclusion) ? null : item.conclusion,
      commits: changes
        .map(({ repo, commit }) => ({
          repo: repo.source.repo,
          commit: commit.commit,
          date: commit.date,
          subject: commit.subject,
        }))
        .sort((a, b) => compareText(a.date, b.date)),
    });
  }
  rows.sort((a, b) => compareText(b.changed_at, a.changed_at) || compareText(a.id, b.id));

  const excluded = { bookkeeping: 0, merges: 0, other_projects: 0 };
  const unregistered: RegisterLogCommit[] = [];
  for (const repo of repos) {
    for (const commit of repo.commits) {
      if (!inRange(commit.date)) continue;
      if (commit.parents.length > 1) {
        if (repo !== project || !changesContent(commit.commit)) excluded.merges += 1;
      } else if (!isChange(repo, commit)) excluded.bookkeeping += 1;
      else if (repo.otherProject.has(commit.commit)) excluded.other_projects += 1;
      else if (!repo.items.has(commit.commit)) {
        unregistered.push({
          repo: repo.source.repo,
          commit: commit.commit,
          date: commit.date,
          subject: commit.subject,
        });
      }
    }
  }
  unregistered.sort((a, b) => compareText(b.date, a.date));

  return {
    project: projectId,
    since: query.since,
    until: query.until ?? null,
    statuses: query.statuses ? [...query.statuses] : null,
    repositories,
    counts: { items: rows.length, unregistered: unregistered.length, excluded },
    items: rows.slice(0, query.limit),
    unregistered: unregistered.slice(0, query.limit),
  };
}

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

// ================================
// Formatting
// ================================

const SHORT_HASH = 9;
const MAX_ROW_COMMITS = 3;
const MAX_CONCLUSION = 80;

function oneLine(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function commitCell(commits: readonly RegisterLogCommit[]): string {
  if (commits.length === 0) return "-";
  // 新しい方を残す（JSON には全部を出す）。
  const shown = commits
    .slice(-MAX_ROW_COMMITS)
    .map((commit) => `${commit.repo}:${commit.commit.slice(0, SHORT_HASH)}`);
  const hidden = commits.length - shown.length;
  return `${shown.join(",")}${hidden > 0 ? ` +${hidden}` : ""}`;
}

function summaryCell(item: RegisterLogItem): string {
  if (item.conclusion === null) return item.title;
  const characters = [...oneLine(item.conclusion)];
  const conclusion =
    characters.length > MAX_CONCLUSION
      ? `${characters.slice(0, MAX_CONCLUSION).join("")}...`
      : characters.join("");
  return `${item.title} => ${conclusion}`;
}

function countLabel(shown: number, total: number): string {
  return shown < total ? `${shown} of ${total}` : String(total);
}

export function formatRegisterLog(result: RegisterLogResult, timeZone: string): string {
  const { counts } = result;
  const range = `${result.since}..${result.until ?? ""}`;
  const lines = [
    `Items changed in ${result.project} (${range}): ${countLabel(result.items.length, counts.items)}`,
  ];
  if (result.items.length > 0) {
    lines.push(
      "",
      ...renderRegisterTable(
        ["date", "id", "type", "status", "commits", "title => conclusion"],
        result.items.map((item) => [
          item.date,
          item.id,
          item.type,
          item.status,
          commitCell(item.commits),
          summaryCell(item),
        ]),
      ),
    );
  }
  lines.push(
    "",
    `Commits without a register item: ${countLabel(result.unregistered.length, counts.unregistered)}`,
  );
  if (result.unregistered.length > 0) {
    lines.push(
      "",
      ...renderRegisterTable(
        ["date", "commit", "subject"],
        result.unregistered.map((commit) => [
          registerDateFromTimestamp(commit.date, timeZone),
          commitCell([commit]),
          commit.subject,
        ]),
      ),
    );
  }
  const { bookkeeping, merges, other_projects: others } = counts.excluded;
  lines.push(
    "",
    `Left out: ${bookkeeping} bookkeeping commits, ${merges} merges, ${others} commits of other projects`,
  );
  return `${lines.join("\n")}\n`;
}
