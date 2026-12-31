// `register show`（PJR-453M）の部品。1 つの登録項目の個票と、それを `Refs:` で指す commit を読む。
//
// 個票は、`sync` が有効なら登録簿の専用ブランチ、無効なら作業ツリーから読む。commit はブランチを問わず
// 探し、統合ブランチに入っているかを分ける。書き込みも `git fetch` もしない。

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import type { OwnRepositoryCheck } from "../shared/commit-refs.js";
import { gitOutput, gitProbe, gitResult } from "../shared/git.js";
import { registerSyncBranchName } from "../shared/register-branch.js";
import type { SpecDojoProjectConfig } from "../shared/specdojo-config.js";
import { registerDateFromTimestamp } from "./date.js";
import {
  readRegisterEventsFromContent,
  registerEventFilePath,
  type RegisterEventV1,
} from "./events.js";
import {
  displayIdFromTicketFilename,
  isPlaceholderCell,
  PJR_ID_RE,
  readRegisterItemContent,
  type PjrItem,
} from "./item.js";
import {
  commitRefs,
  isUnder,
  LOG_COMMIT_FORMAT,
  parseLogCommits,
  type LogCommit,
  type RegisterLogRepository,
} from "./log.js";
import { openRegisterRefs, refExists } from "./ref-snapshot.js";
import { readTicketSections, type TicketSection } from "./section.js";
import { ticketSectionAliases } from "./ticket-headings.js";

// ================================
// Ticket
// ================================

export type RegisterShowSource =
  | { kind: "branch"; ref: string; commit: string; path: string }
  | { kind: "working-tree"; path: string };

export type RegisterShowTicket = {
  source: RegisterShowSource;
  item: PjrItem;
  events: readonly RegisterEventV1[];
  content: string;
  /** 同じ場所にある全項目の ID。付け替え前の ID が、今は別の項目のものかを確かめるのに使う。 */
  ids: ReadonlySet<string>;
};

export type RegisterShowQuery = {
  id: string;
  rootDir: string;
  projectId: string;
  project: Pick<SpecDojoProjectConfig, "sync">;
  /** 登録簿のディレクトリの絶対パス。 */
  registerDir: string;
};

type TicketReader = {
  label: string;
  ids: ReadonlySet<string>;
  read: (id: string) => Omit<RegisterShowTicket, "ids"> | undefined;
};

function repoPath(rootDir: string, path: string): string {
  return relative(rootDir, path).split(sep).join("/");
}

/**
 * 専用ブランチの手元とリモート追跡のうち、読む ref。片方がもう片方を含むなら新しい方だけにする
 * （event の数が同じでも、本文だけが新しいことがあるため）。分かれていれば両方を読み比べる。
 */
function newestSyncRefs(rootDir: string, local: string, remote: string): string[] {
  const existing = [local, remote].filter((ref) => refExists(rootDir, ref));
  if (existing.length < 2) return existing;
  const contains = (older: string, newer: string): boolean =>
    gitResult(rootDir, ["merge-base", "--is-ancestor", older, newer]).status === 0;
  if (contains(remote, local)) return [local];
  if (contains(local, remote)) return [remote];
  return existing;
}

function branchReader(query: RegisterShowQuery): TicketReader | undefined {
  const { rootDir } = query;
  const sync = registerSyncBranchName(query.projectId, query.project);
  if (!sync) return undefined;
  const refs = newestSyncRefs(
    rootDir,
    `refs/heads/${sync.branch}`,
    `refs/remotes/${sync.remote}/${sync.branch}`,
  );
  if (refs.length === 0) return undefined;
  const register = openRegisterRefs(rootDir, refs, repoPath(rootDir, query.registerDir));
  return {
    label: refs.join(", "),
    ids: register.ids,
    read: (id) => {
      const [entry] = register.read(new Set([id]));
      if (!entry) return undefined;
      const { ref, file, item, events, content } = entry;
      const { commit } = register.commits.find((found) => found.ref === ref)!;
      return { source: { kind: "branch", ref, commit, path: file }, item, events, content };
    },
  };
}

function workingTreeReader(query: RegisterShowQuery): TicketReader {
  const files = new Map<string, string>();
  for (const name of existsSync(query.registerDir) ? readdirSync(query.registerDir) : []) {
    const id = displayIdFromTicketFilename(name);
    if (id) files.set(id, name);
  }
  return {
    label: `the working tree (${repoPath(query.rootDir, query.registerDir)})`,
    ids: new Set(files.keys()),
    read: (id) => {
      const name = files.get(id);
      if (name === undefined) return undefined;
      const path = join(query.registerDir, name);
      const content = readFileSync(path, "utf8");
      const parsed = readRegisterItemContent(content, name);
      if (!parsed) return undefined;
      const eventPath = registerEventFilePath(query.registerDir, id);
      const events = existsSync(eventPath)
        ? readRegisterEventsFromContent(readFileSync(eventPath, "utf8"), eventPath)
        : [];
      const source = { kind: "working-tree" as const, path: repoPath(query.rootDir, path) };
      return { source, item: parsed.item, events, content };
    },
  };
}

/** 1 文字の違い・抜け・余分か、隣り合う 2 文字の入れ替わりか。 */
function isOneTypoAway(a: string, b: string): boolean {
  let start = 0;
  while (start < a.length && a[start] === b[start]) start += 1;
  const restA = a.slice(start);
  const restB = b.slice(start);
  return (
    restA.slice(1) === restB.slice(1) ||
    restA.slice(1) === restB ||
    restA === restB.slice(1) ||
    (restA.length > 1 &&
      restA[0] === restB[1] &&
      restA[1] === restB[0] &&
      restA.slice(2) === restB.slice(2))
  );
}

const MAX_SIMILAR_IDS = 5;

/** 打ち間違いとして近い ID。途中（`PJR-` の後の 2 文字以上）までの ID なら、続きの候補も挙げる。 */
export function similarRegisterIds(id: string, ids: Iterable<string>): string[] {
  const key = id.replace(/^PJR-?/, "");
  return [...ids]
    .filter((candidate) => {
      const other = candidate.slice("PJR-".length);
      return isOneTypoAway(key, other) || (key.length >= 2 && other.startsWith(key));
    })
    .sort()
    .slice(0, MAX_SIMILAR_IDS);
}

function notFoundError(query: RegisterShowQuery, reader: TicketReader): Error {
  const { id, projectId } = query;
  const lines = [
    PJR_ID_RE.test(id)
      ? `Register item not found: ${id} in ${reader.label}`
      : `Invalid item ID: "${id}". Must match PJR-XXXX`,
  ];
  const inWorkingTree = workingTreeReader(query).read(id);
  if (inWorkingTree) {
    lines.push(`The working tree has ${inWorkingTree.source.path}, which is not on the branch yet`);
  }
  const similar = similarRegisterIds(id, reader.ids);
  if (similar.length > 0) {
    lines.push(
      "Similar IDs:",
      ...similar.map((candidate) => {
        const item = reader.read(candidate)?.item;
        return `  ${candidate}  ${item?.status ?? "-"}  ${item?.title ?? "-"}`;
      }),
    );
  }
  lines.push(
    `To find an item by its title: specdojo register log --project ${projectId} --since <date>`,
  );
  return new Error(lines.join("\n"));
}

/** 項目の最新の個票を読む。無い ID では、近い ID と探し方を添えたエラーを投げる。 */
export function readRegisterShowTicket(
  query: RegisterShowQuery,
  warn: (message: string) => void,
): RegisterShowTicket {
  const branch = branchReader(query);
  if (!branch && query.project.sync?.enabled) {
    warn(
      `sync is enabled but the register branch does not exist in ${query.rootDir}; ` +
        "read the working tree instead, which may not be the latest",
    );
  }
  const reader = branch ?? workingTreeReader(query);
  const ticket = reader.read(query.id);
  if (!ticket) throw notFoundError(query, reader);
  return { ...ticket, ids: reader.ids };
}

/** `--section` の指定で章を選ぶ。省けば全部を返す。日本語と英語のどちらの章の名前でも選べる。 */
export function selectTicketSections(
  content: string,
  names: readonly string[] | undefined,
): TicketSection[] {
  const sections = readTicketSections(content);
  if (!names || names.length === 0) return sections;
  const selected = names.map((raw) => {
    const name = raw.trim();
    const aliases = ticketSectionAliases(name);
    const found =
      sections.find((section) => section.title === name) ??
      sections.find((section) => aliases.includes(section.title));
    if (!found) {
      throw new Error(
        `Section "${name}" not found in the ticket. ` +
          `Sections: ${sections.map((section) => section.title).join(", ")}`,
      );
    }
    return found;
  });
  return [...new Set(selected)];
}

// ================================
// Commits
// ================================

export type RegisterShowFile = {
  /** `git diff --name-status` の 1 文字（A・M・D・R など）。 */
  status: string;
  path: string;
  previous_path?: string;
  /** 行数。バイナリは null。 */
  additions: number | null;
  deletions: number | null;
};

export type RegisterShowCommit = {
  commit: string;
  date: string;
  subject: string;
  /** 統合ブランチに入っているか。統合ブランチが無くて分からなければ null。 */
  integrated: boolean | null;
  /** 統合ブランチに入っていない commit を含むブランチ（リモート追跡は `<remote>/<branch>`）。 */
  branches: string[];
  files: RegisterShowFile[];
  /** `files` から除いた、登録簿と実行記録のファイルの数。 */
  bookkeeping_files: number;
  /** `--diff` のときだけある。 */
  diff?: string;
};

export type RegisterShowRepository = Pick<RegisterLogRepository, "repo" | "status" | "reason"> & {
  integration_branch: string | null;
  commits: RegisterShowCommit[];
  /** 出さなかった commit の数。`merges` は、取り込んだだけで自分の変更が無い merge。 */
  excluded: { bookkeeping: number; merges: number };
};

export type RegisterShowRepoSource = {
  repo: string;
  repoRoot: string;
  /** 設定の統合ブランチ。無ければ今のブランチを使う。 */
  integrationBranch: string | undefined;
  /** 記帳とみなすディレクトリ。プロダクトリポジトリでは空。 */
  bookkeepingPaths: readonly string[];
};

function shortRef(ref: string): string {
  return ref.replace(/^refs\/(?:heads|remotes)\//, "");
}

function integrationRef(source: RegisterShowRepoSource): string | undefined {
  const { repoRoot, integrationBranch } = source;
  if (!integrationBranch) {
    const head = gitResult(repoRoot, ["symbolic-ref", "--quiet", "HEAD"]);
    const ref = head.status === 0 ? String(head.stdout).trim() : "";
    return ref && refExists(repoRoot, ref) ? ref : undefined;
  }
  // clone したばかりで手元のブランチが無ければ、リモート追跡のブランチを使う。
  const remotes = gitOutput(repoRoot, ["remote"]).split(/\r?\n/).filter(Boolean);
  return [
    `refs/heads/${integrationBranch}`,
    ...remotes.map((remote) => `refs/remotes/${remote}/${integrationBranch}`),
  ].find((ref) => refExists(repoRoot, ref));
}

function branchesContaining(repoRoot: string, commit: string): string[] {
  const output = gitOutput(repoRoot, [
    "for-each-ref",
    `--contains=${commit}`,
    "--format=%(refname)%09%(symref)",
    "refs/heads",
    "refs/remotes",
  ]);
  return output.split(/\r?\n/).flatMap((line) => {
    const [ref, symref] = line.split("\t");
    // `origin/HEAD` は別のブランチの別名なので出さない。
    return ref && !symref ? [shortRef(ref)] : [];
  });
}

/** 通常の commit は親との差分、merge はどの親とも違うファイルだけの差分を読む引数。 */
function diffTreeArgs(commit: LogCommit, ...format: string[]): string[] {
  const combined = commit.parents.length > 1 ? ["-c"] : [];
  return [
    "diff-tree",
    "-r",
    "--root",
    "--no-commit-id",
    "-M",
    ...combined,
    ...format,
    commit.commit,
  ];
}

function zeroFields(output: string): string[] {
  return output.split("\0").slice(0, -1);
}

type NamedFile = Pick<RegisterShowFile, "status" | "path" | "previous_path">;
type LineCounts = Pick<RegisterShowFile, "additions" | "deletions">;

export function parseNameStatus(output: string): NamedFile[] {
  const fields = zeroFields(output);
  const files: NamedFile[] = [];
  for (let index = 0; index < fields.length;) {
    const [status] = fields[index];
    // 名前の変更と複写は、元と先のパスが続く。
    const renamed = status === "R" || status === "C";
    files.push(
      renamed
        ? { status, path: fields[index + 2], previous_path: fields[index + 1] }
        : { status, path: fields[index + 1] },
    );
    index += renamed ? 3 : 2;
  }
  return files;
}

export function parseNumstat(output: string): Map<string, LineCounts> {
  const fields = zeroFields(output);
  const counts = new Map<string, LineCounts>();
  const count = (value: string): number | null => (value === "-" ? null : Number(value));
  for (let index = 0; index < fields.length;) {
    const [additions, deletions, ...rest] = fields[index].split("\t");
    const path = rest.join("\t");
    // 名前を変えたファイルはパスが空で、元と先のパスが続く。
    const renamed = path === "";
    counts.set(renamed ? fields[index + 2] : path, {
      additions: count(additions),
      deletions: count(deletions),
    });
    index += renamed ? 3 : 1;
  }
  return counts;
}

function readFiles(repoRoot: string, commit: LogCommit): RegisterShowFile[] {
  const isMerge = commit.parents.length > 1;
  // merge の状態は親ごとに並ぶため読まず、変えたことだけを示す。行数は第 1 親との差分で数える。
  const names = isMerge
    ? zeroFields(gitOutput(repoRoot, diffTreeArgs(commit, "--name-only", "-z"))).map(
        (path): NamedFile => ({ status: "M", path }),
      )
    : parseNameStatus(gitOutput(repoRoot, diffTreeArgs(commit, "--name-status", "-z")));
  if (names.length === 0) return [];
  const counts = parseNumstat(
    gitOutput(
      repoRoot,
      isMerge
        ? ["diff-tree", "-r", "--numstat", "-z", commit.parents[0], commit.commit]
        : diffTreeArgs(commit, "--numstat", "-z"),
    ),
  );
  return names.map((file) => ({
    ...file,
    ...(counts.get(file.path) ?? { additions: null, deletions: null }),
  }));
}

function readDiff(source: RegisterShowRepoSource, commit: LogCommit): string {
  return gitOutput(source.repoRoot, [
    // 利用者の設定した外部のコマンドは起動しない。
    ...diffTreeArgs(commit, "-p", "--no-color", "--no-ext-diff", "--no-textconv"),
    "--",
    ".",
    ...source.bookkeepingPaths.map((path) => `:(top,exclude,literal)${path}`),
  ]);
}

/** `ids`（今の ID と付け替え前の ID）を `Refs:` で指す commit を、全ブランチから古い順に読む。 */
export function readRegisterShowRepository(
  source: RegisterShowRepoSource,
  projectId: string,
  ids: readonly string[],
  withDiff: boolean,
  isOwnRepository?: OwnRepositoryCheck,
): RegisterShowRepository {
  const { repoRoot } = source;
  if (gitProbe(repoRoot, ["rev-parse", "--git-dir"]).status !== 0) {
    throw new Error(`${repoRoot} is not a Git repository`);
  }
  const integration = integrationRef(source);
  const result: RegisterShowRepository = {
    repo: source.repo,
    status: "read",
    integration_branch: integration ? shortRef(integration) : null,
    commits: [],
    excluded: { bookkeeping: 0, merges: 0 },
  };
  const hasHead = gitProbe(repoRoot, ["rev-parse", "--verify", "--quiet", "HEAD"]).status === 0;
  const commits = parseLogCommits(
    gitOutput(repoRoot, [
      "log",
      "--reverse",
      `--format=${LOG_COMMIT_FORMAT}`,
      "--fixed-strings",
      ...ids.map((id) => `--grep=${id}`),
      "--branches",
      "--remotes",
      // どのブランチにも無い、切り離した HEAD の commit も読む。
      ...(hasHead ? ["HEAD"] : []),
      "--",
    ]),
  ).filter((commit) =>
    commitRefs(commit.body, projectId, isOwnRepository).own.some((id) => ids.includes(id)),
  );

  for (const commit of commits) {
    const all = readFiles(repoRoot, commit);
    if (all.length === 0 && commit.parents.length > 1) {
      result.excluded.merges += 1;
      continue;
    }
    const files = all.filter(
      ({ path }) => !source.bookkeepingPaths.some((directory) => isUnder(path, directory)),
    );
    if (all.length > 0 && files.length === 0) {
      result.excluded.bookkeeping += 1;
      continue;
    }
    const integrated = integration
      ? gitResult(repoRoot, ["merge-base", "--is-ancestor", commit.commit, integration]).status ===
        0
      : null;
    result.commits.push({
      commit: commit.commit,
      date: commit.date,
      subject: commit.subject,
      integrated,
      branches: integrated ? [] : branchesContaining(repoRoot, commit.commit),
      files,
      bookkeeping_files: all.length - files.length,
      ...(withDiff ? { diff: readDiff(source, commit) } : {}),
    });
  }
  return result;
}

/** `Refs:` で探す ID。付け替え前の ID を含めるが、今は別の項目が使っている ID は含めない。 */
export function registerShowRefIds(ticket: RegisterShowTicket): string[] {
  const previous = ticket.events
    .flatMap((event) => event.changes)
    .flatMap((change) => (change.field === "id" && change.from ? [change.from] : []))
    .filter((id) => !ticket.ids.has(id));
  return [...new Set([ticket.item.id, ...previous])];
}

// ================================
// Result and formatting
// ================================

export type RegisterShowResult = {
  project: string;
  id: string;
  title: string;
  type: string;
  status: string;
  priority: string;
  owner: string;
  registered_at: string | null;
  due: string | null;
  completed_at: string | null;
  conclusion: string | null;
  source: RegisterShowSource;
  sections: TicketSection[];
  repositories: RegisterShowRepository[];
};

export function buildRegisterShowResult(
  projectId: string,
  ticket: RegisterShowTicket,
  sections: TicketSection[],
  repositories: RegisterShowRepository[],
): RegisterShowResult {
  const { item } = ticket;
  const orNull = (value: string): string | null => (isPlaceholderCell(value) ? null : value);
  return {
    project: projectId,
    id: item.id,
    title: item.title,
    type: item.type,
    status: item.status,
    priority: item.priority,
    owner: item.owner,
    registered_at: orNull(item.registeredAt),
    due: orNull(item.due),
    completed_at: orNull(item.completedAt),
    conclusion: orNull(item.conclusion),
    source: ticket.source,
    sections,
    repositories,
  };
}

const SHORT_HASH = 9;
const MAX_FILES = 30;

function commitPlace(commit: RegisterShowCommit, integrationBranch: string | null): string {
  if (commit.integrated) return `in ${integrationBranch}`;
  const branches = commit.branches.length > 0 ? commit.branches.join(", ") : "no branch (HEAD)";
  return commit.integrated === null
    ? `on ${branches}`
    : `NOT in ${integrationBranch}; on ${branches}`;
}

function fileLine(file: RegisterShowFile): string {
  const path = file.previous_path ? `${file.previous_path} => ${file.path}` : file.path;
  const counts = file.additions === null ? "binary" : `+${file.additions} -${file.deletions}`;
  return `    ${file.status}  ${path}  ${counts}`;
}

function repositoryLines(repository: RegisterShowRepository, timeZone: string): string[] {
  const { repo, integration_branch: integrationBranch, commits, excluded } = repository;
  if (repository.status === "unreadable") return ["", `${repo}: unreadable`];
  const branch = integrationBranch
    ? `integration branch ${integrationBranch}`
    : "integration branch not found";
  const leftOut = [
    ...(excluded.bookkeeping > 0 ? [`${excluded.bookkeeping} bookkeeping`] : []),
    ...(excluded.merges > 0 ? [`${excluded.merges} merges`] : []),
  ];
  const lines = [
    "",
    `${repo} (${branch}): ${commits.length}` +
      (leftOut.length > 0 ? ` (left out: ${leftOut.join(", ")})` : ""),
  ];
  for (const commit of commits) {
    const date = registerDateFromTimestamp(commit.date, timeZone);
    const hidden = commit.files.length - MAX_FILES;
    lines.push(
      `  ${commit.commit.slice(0, SHORT_HASH)}  ${date}  ${commit.subject}`,
      `    ${commitPlace(commit, integrationBranch)}`,
      ...commit.files.slice(0, MAX_FILES).map(fileLine),
      ...(hidden > 0 ? [`    ... ${hidden} more files (--json lists all of them)`] : []),
      ...(commit.bookkeeping_files > 0
        ? [`    (${commit.bookkeeping_files} bookkeeping files left out)`]
        : []),
      ...(commit.diff ? ["", commit.diff.trimEnd(), ""] : []),
    );
  }
  return lines;
}

export function formatRegisterShow(result: RegisterShowResult, timeZone: string): string {
  const { source } = result;
  const date = (value: string | null): string =>
    value === null ? "-" : registerDateFromTimestamp(value, timeZone);
  const lines = [
    `${result.id} ${result.title}`,
    `status: ${result.status}  type: ${result.type}  priority: ${result.priority}  owner: ${result.owner}`,
    `registered: ${date(result.registered_at)}  due: ${result.due ?? "-"}  completed: ${date(result.completed_at)}`,
    ...(result.conclusion === null ? [] : [`conclusion: ${result.conclusion}`]),
    source.kind === "branch"
      ? `read from: ${source.ref} (${source.commit.slice(0, SHORT_HASH)}) ${source.path}`
      : `read from: working tree ${source.path}`,
    ...result.sections.flatMap((section) => ["", `## ${section.title}`, "", section.body || "-"]),
    "",
    `Commits with "Refs: ${result.project}:${result.id}"`,
    ...result.repositories.flatMap((repository) => repositoryLines(repository, timeZone)),
  ];
  return `${lines.join("\n")}\n`;
}
