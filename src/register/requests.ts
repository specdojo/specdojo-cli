// register の変化から「依頼」だけを選ぶ（PJR-B9YG）。依頼は、受信箱に新しく載った項目（ほかの project から
// の起票）と、同じ project へほかの人が新しく起票した項目。ほかの人の起票は、個票を足した commit の
// 作成者のメールが、手元の Git の `user.email` と違うことで見分ける。メールと名前は、比べるためだけに
// メモリに持ち、結果・一覧・カーソル・誤りの文面のどれにも入れない。
// `register changes --only requests` と `orchestrator attach --notify requests` が使う。
import { existsSync } from "node:fs";
import { posix } from "node:path";
import { resolveManagedProjectRefs, type ManagedProject } from "../coordinator/collect.js";
import { gitResult } from "../shared/git.js";
import type { SpecDojoConfig } from "../shared/specdojo-config.js";
import {
  registerChangesTargets,
  registerTableFooter,
  renderRegisterTable,
  type RegisterChange,
  type RegisterChangesComputation,
  type RegisterChangesProject,
  type RegisterChangesProjectStatus,
} from "./changes.js";
import type { RegisterChangesCursor } from "./changes-cursor.js";
import { displayIdFromRegisterEventFilename } from "./events.js";
import { displayIdFromTicketFilename } from "./item.js";

/** `inbox` は受信箱に新しく載った項目、`other-author` はほかの人の起票。 */
export type RegisterRequestSource = "inbox" | "other-author";

export type RegisterRequest = {
  /** `<label>:PJR-XXXX`（`register changes` の `ref` と同じ）。 */
  ref: string;
  project_id: string;
  repository: string;
  id: string;
  title: string;
  status: string;
  /** 両方に当てはまれば両方を持つ（件数は 1 件）。 */
  sources: RegisterRequestSource[];
  /** 受信箱の項目の起票元の project。 */
  origins: string[];
};

export type RegisterRequestsProject = {
  label: string;
  project_id: string;
  repository: string;
  status: RegisterChangesProjectStatus;
  refs: RegisterChangesProject["refs"];
  /** `user.email` があり、ほかの人の起票を見分けられるか。 */
  author_check: boolean;
  reason?: string;
};

export type RegisterRequestsResult = {
  only: "requests";
  project: string;
  checked_at: string;
  initialized: boolean;
  acked: boolean;
  /** 両方に当てはまる項目は `inbox` だけに数える（`total` は項目の数）。 */
  counts: { total: number; inbox: number; other_author: number };
  /** 一覧に出さない、依頼ではない変化の件数。 */
  other_changes: { total: number; new: number; transition: number };
  projects: RegisterRequestsProject[];
  requests: RegisterRequest[];
};

/** 個票を足した commit の作成者のメールの控え（メモリの中だけ）。分からない項目は空文字列。 */
export type RegisterAuthorCache = Map<string, string>;

function normalizedEmail(value: string): string {
  return value.trim().toLowerCase();
}

function gitUserEmail(repoRoot: string): string | undefined {
  const result = gitResult(repoRoot, ["config", "--get", "user.email"]);
  if (result.status !== 0 || typeof result.stdout !== "string") return undefined;
  return normalizedEmail(result.stdout) || undefined;
}

/** `user.email` が無く、ほかの人の起票を見分けられない project のラベル。 */
export function projectsWithoutUserEmail(
  rootDir: string,
  config: SpecDojoConfig,
  projectId: string,
): string[] {
  return registerChangesTargets(rootDir, config, projectId)
    .filter((managed) => existsSync(managed.repoRoot) && !gitUserEmail(managed.repoRoot))
    .map((managed) => managed.label);
}

/** `user.email` が無いときの案内（1 行）。 */
export function missingUserEmailNotice(labels: readonly string[]): string {
  return (
    `Git user.email is not set for ${labels.join(", ")}; ` +
    "items added by other people cannot be told apart, so only inbox items are counted"
  );
}

/**
 * `ids` の個票か event のファイルを最初に足した commit の作成者のメールを読む。`exclude` は、その項目が
 * まだ無かった commit（前に読んだ位置）で、読む履歴をそこから後に絞る。Git が失敗したら undefined。
 */
function addedByEmail(
  repoRoot: string,
  registerPath: string,
  ids: ReadonlySet<string>,
  commits: readonly string[],
  exclude: readonly string[],
): Map<string, string> | undefined {
  const register = posix.normalize(registerPath.replaceAll("\\", "/")).replace(/\/$/, "");
  const result = gitResult(repoRoot, [
    "--literal-pathspecs",
    "-c",
    "core.quotePath=false",
    "-c",
    "diff.relative=false",
    "-c",
    "log.follow=false",
    "log",
    "--no-show-signature",
    "--no-color",
    "--diff-filter=A",
    "--no-renames",
    "--name-only",
    "--format=%x01%ae",
    ...new Set(commits),
    ...[...new Set(exclude)].map((commit) => `^${commit}`),
    "--",
    register,
  ]);
  if (result.status !== 0 || typeof result.stdout !== "string") return undefined;
  const found = new Map<string, string>();
  let email = "";
  for (const line of result.stdout.split(/\r?\n/)) {
    if (line.startsWith("\x01")) {
      email = normalizedEmail(line.slice(1));
      continue;
    }
    const name = posix.basename(line);
    const id = displayIdFromTicketFilename(name) ?? displayIdFromRegisterEventFilename(name);
    // 新しい commit から並ぶため、後の行（最初に足した commit）で上書きする。題を変えて個票の名前が
    // 変わっても、起票した人を見る。
    if (id && ids.has(id)) found.set(id, email);
  }
  return found;
}

/** 新しく増えた項目のうち、ほかの人が起票したもの。`user.email` が無ければ undefined。 */
function itemsAddedByOthers(opts: {
  rootDir: string;
  config: SpecDojoConfig;
  managed: ManagedProject;
  ids: readonly string[];
  commits: readonly string[];
  previous: readonly string[];
  authors: RegisterAuthorCache;
}): Set<string> | undefined {
  const { managed, authors } = opts;
  if (!existsSync(managed.repoRoot)) return undefined;
  const own = gitUserEmail(managed.repoRoot);
  if (!own) return undefined;
  const keyOf = (id: string): string => `${managed.repositoryKey}\n${managed.projectId}\n${id}`;
  const unknown = new Set(opts.ids.filter((id) => !authors.has(keyOf(id))));
  if (unknown.size > 0) {
    const resolved = resolveManagedProjectRefs(opts.rootDir, opts.config, managed);
    if (!("unreadable" in resolved)) {
      const { repoRoot, registerPath } = resolved;
      const read = (exclude: readonly string[]): boolean => {
        const found = addedByEmail(repoRoot, registerPath, unknown, opts.commits, exclude);
        for (const [id, email] of found ?? []) {
          authors.set(keyOf(id), email);
          unknown.delete(id);
        }
        return found !== undefined;
      };
      // 前に読んだ commit が無くなっているときと、その範囲に無い項目は、履歴の全部から探す。
      if (opts.previous.length > 0) read(opts.previous);
      if (unknown.size > 0 && read([])) for (const id of unknown) authors.set(keyOf(id), "");
    }
  }
  return new Set(
    opts.ids.filter((id) => {
      const author = authors.get(keyOf(id));
      return author !== undefined && author !== "" && author !== own;
    }),
  );
}

/**
 * 監視の部品の結果（`checkRegisterChanges`）から依頼を選ぶ。書き込みはしない。`cursor` は、その結果を
 * 数えるのに使ったカーソル。`authors` を渡すと、同じ項目の作成者を Git から 2 回読まない。
 */
export function selectRegisterRequests(opts: {
  rootDir: string;
  config: SpecDojoConfig;
  cursor: RegisterChangesCursor | null;
  computation: RegisterChangesComputation;
  authors?: RegisterAuthorCache;
}): RegisterRequestsResult {
  const { result } = opts.computation;
  const authors: RegisterAuthorCache = opts.authors ?? new Map<string, string>();
  const targets = registerChangesTargets(opts.rootDir, opts.config, result.project);
  const counts = { total: 0, inbox: 0, other_author: 0 };
  const other = { total: 0, new: 0, transition: 0 };
  const requests: RegisterRequest[] = [];
  // `result.projects` は `targets` と同じ順に並ぶ。
  const projects = targets.map((managed, index): RegisterRequestsProject => {
    const project = result.projects[index];
    const byId = new Map<string, RegisterChange[]>();
    for (const change of result.changes) {
      if (change.ref !== `${managed.label}:${change.id}`) continue;
      byId.set(change.id, [...(byId.get(change.id) ?? []), change]);
    }
    const added = [...byId]
      .filter(([, changes]) => changes.some((change) => change.kind === "new"))
      .map(([id]) => id);
    const previous = opts.cursor?.projects.find(
      (entry) =>
        entry.project_id === managed.projectId && entry.repository_key === managed.repositoryKey,
    );
    const byOthers = itemsAddedByOthers({
      rootDir: opts.rootDir,
      config: opts.config,
      managed,
      ids: added,
      commits: project.refs.map((entry) => entry.commit),
      previous: (previous?.refs ?? []).map((entry) => entry.commit),
      authors,
    });
    for (const [id, changes] of byId) {
      const inbox = changes.find((change) => change.kind === "inbox");
      const sources: RegisterRequestSource[] = [];
      if (inbox) sources.push("inbox");
      if (byOthers?.has(id)) sources.push("other-author");
      for (const { kind } of changes) {
        if (kind === "inbox" || (kind === "new" && sources.length > 0)) continue;
        other[kind] += 1;
        other.total += 1;
      }
      if (sources.length === 0) continue;
      counts.total += 1;
      counts[inbox ? "inbox" : "other_author"] += 1;
      const { ref, project_id, repository, title, status } = changes[0];
      requests.push({
        ref,
        project_id,
        repository,
        id,
        title,
        status,
        sources,
        origins: inbox?.origins ?? [],
      });
    }
    return {
      label: project.label,
      project_id: project.project_id,
      repository: project.repository,
      status: project.status,
      refs: project.refs,
      author_check: byOthers !== undefined,
      ...(project.reason === undefined ? {} : { reason: project.reason }),
    };
  });
  return {
    only: "requests",
    project: result.project,
    checked_at: result.checked_at,
    initialized: result.initialized,
    acked: result.acked,
    counts,
    other_changes: other,
    projects,
    requests,
  };
}

function sourceCell(request: RegisterRequest): string {
  return request.sources
    .map((source) =>
      source === "inbox" ? `inbox from ${request.origins.join(",")}` : "other author",
    )
    .join(" + ");
}

/** 表の形。1 行目に依頼の件数、2 行目にほかの変化の件数、続けて依頼の一覧。 */
export function formatRegisterRequestsTable(result: RegisterRequestsResult): string {
  const { counts, other_changes: other } = result;
  const lines = result.initialized
    ? [
        `Initialized the register changes cursor for ${result.project}; changes are counted from the next run.`,
      ]
    : [
        `Register requests for ${result.project}: ${counts.total} ` +
          `(inbox ${counts.inbox}, other author ${counts.other_author})`,
        `Other changes not listed: ${other.total} (new ${other.new}, transition ${other.transition})`,
      ];
  if (result.requests.length > 0) {
    lines.push(
      "",
      ...renderRegisterTable(
        ["ref", "repository", "source", "status", "title"],
        result.requests.map((request) => [
          request.ref,
          request.repository,
          sourceCell(request),
          request.status,
          request.title,
        ]),
      ),
    );
  }
  lines.push(...registerTableFooter(result));
  return `${lines.join("\n")}\n`;
}
