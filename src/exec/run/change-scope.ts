import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { isAbsolute, join, posix, relative } from "node:path";
import { unified } from "unified";
import remarkParse from "remark-parse";
import { TICKET_EXCLUDED_PLAN_TITLES, TICKET_HEADING } from "../../register/ticket-headings.js";
import { collectDocIndexEntries } from "../../docs/doc-index.js";
import {
  collectRepoDocIndexes,
  resolveDocIdPath,
  type RepoDocIndexes,
} from "../../docs/repo-doc-ids.js";
import {
  repoResolverContextForProject,
  resolveRepoCheckout,
  type RepoResolverContext,
} from "../../shared/repo-resolver.js";
import { authoredKataPath, authoringKind, isAuthoringApproach } from "../../kata/authoring.js";
import type { Approach } from "../../shared/agent-types.js";
import { readSpecdojoNamespace } from "../../docs/frontmatter-namespace.js";
import { documentHeadingPattern } from "../../shared/document-headings.js";
import { gitEnvironment } from "../../shared/git-environment.js";
import { refusedGitReason } from "../../shared/git-pointer.js";
import { insertBeforePlanConventions } from "../../shared/plan-conventions.js";
import { execMessagePattern, execOutputLocale, execTranslator } from "../messages/index.js";
import { resolveDeliverableByDocId } from "../plans-core.js";
import {
  delay,
  isLiveLock,
  readLockOwner,
  releaseLock,
  tryAcquireLock,
  tryRemoveStaleLock,
  type LockHandle,
  type WaitOptions,
} from "../slot-lock.js";
import { withoutEnglishUnchangedPaths } from "./change-scope-english.js";
import { execLocksDir } from "./lock.js";

export type ChangeScope = {
  paths: string[];
  unknown: boolean;
  /** 調べるだけの項目。何も変えないため、どの範囲とも重ならない（PJR-65DF）。 */
  readOnly?: true;
};

/** 調べるだけの項目の範囲。個票と plan に書かれた場所は読む場所なので、読み取らない。 */
export function readOnlyChangeScope(): ChangeScope {
  return { paths: [], unknown: false, readOnly: true };
}
export type UnknownScopePolicy = "parallel" | "serialize";
export type ScopeWait = { item: string; blocker: string; overlap: string; at: string };

/** What is left of the run that owns a reservation, read from the current state. */
export type ScopeOwnerInspection = {
  /** No worktree, no task branch, and no running or stopped state: nothing can be integrated. */
  releasable: boolean;
  /** The task is no longer in the schedule, so it cannot be resumed. */
  removed: boolean;
  /** What is left, or why it could not be determined. */
  detail: string;
  releaseCommand: string;
  /** Files with changes not integrated yet (`<repo>:<path>`); undefined when undeterminable. */
  changes: () => string[] | undefined;
};

export class ChangeScopeBlockedError extends Error {}

export function parseUnknownScopePolicy(value?: string): UnknownScopePolicy {
  if (value === undefined || value === "parallel" || value === "serialize")
    return value ?? "parallel";
  throw new Error("--unknown-scope must be parallel or serialize");
}

// No filesystem access: declarations may name a file that does not exist yet. Glob prefixes
// conservatively reserve their parent directory; line/function suffixes reserve the whole file.
export function normalizeScopePath(value: string): string | undefined {
  const text = value
    .trim()
    .replaceAll("\\", "/")
    .replace(/#.*$|:\d+(?::\d+)?$/g, "");
  if (!text || text.startsWith("/") || text.includes("://")) return undefined;
  const match = text.match(/^(?:([a-zA-Z][\w-]*):)?(.*)$/);
  if (!match) return undefined;
  const repo = match[1] ?? "project";
  let path = match[2]!;
  const glob = path.search(/[*?{[]/);
  if (glob >= 0) path = path.slice(0, glob).replace(/[^/]*$/, "");
  path = posix.normalize(path).replace(/\/$/, "");
  if (path === ".." || path.startsWith("../")) return undefined;
  return `${repo}:${path}`;
}

function isBroadScopePath(normalized: string, value: string, repoRoot: string): boolean {
  const path = normalized.slice(normalized.indexOf(":") + 1);
  if (path === ".") return true;
  if (path.includes("/")) return false;
  if (/\/$|(?:^|\/)\.{1,2}$|[*?{[]/.test(value)) return true;
  // An extensionless root file (for example ./Dockerfile) is still a concrete file. Only
  // treat directory syntax or a verified directory as broad, including dotted directories.
  try {
    return normalized.startsWith("project:") && statSync(join(repoRoot, path)).isDirectory();
  } catch {
    return false;
  }
}

// Headings of the plan sections that state what the task edits, in every language of the table.
const PLAN_SCOPE_HEADINGS = documentHeadingPattern(
  "phasePurpose",
  "taskPurpose",
  "runPurpose",
  "targetItem",
  "targetDeliverable",
  "targetDeliverableAndKata",
  "targetAndReferences",
  "sourceAndEditTargets",
  "newKata",
  "ticketInput",
  "ticketConditions",
  "completionGoals",
);
const FINDING_HEADINGS = new RegExp(
  `^${documentHeadingPattern("gradeFindings", "kataCauseFindings")}$`,
);
const APPROACH_HEADING = new RegExp(`^${documentHeadingPattern("approach")}$`);

// Generated plans mix task inputs with shared operating instructions. Read only task-specific
// sections, including findings nested under the otherwise shared procedure section. Parse real
// headings so headings in fenced examples cannot change which sections are selected.
// i18n-exempt: 個票と plan の見出しを読み取る語。出力しない。
function scopeInputText(text: string): string {
  const isPlan = readSpecdojoNamespace(text).type === "exec-plan" || /^# .*Plan:/m.test(text);
  const body = text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "");
  const headings = unified()
    .use(remarkParse)
    .parse(body)
    .children.filter((node) => node.type === "heading");
  const parts: string[] = [];
  let include = true;
  let start = 0;
  let currentSection = "";
  for (const heading of headings) {
    const offset = heading.position!.start.offset!;
    if (include) parts.push(body.slice(start, offset));
    const title = body
      .slice(offset, heading.position!.end.offset!)
      .replace(/^#+\s+(?:\d+(?:\.\d+)*\.\s*)?/, "")
      .trim();
    if (heading.depth === 2) {
      if (
        new RegExp(
          `^(?:${TICKET_EXCLUDED_PLAN_TITLES}|共通|Common:\\s|${execMessagePattern("scope.waits")})`,
          "i",
        ).test(title)
      ) {
        include = false;
        break;
      }
      // 「新しく作る実践の型」は PJR-1SN2 より前の plan の見出し（非推奨。外す版は _UNDECIDED_）。
      include =
        !isPlan ||
        new RegExp(
          `^(?:この.*行うこと|対象|個票の(?:入力|追加完了条件)|概要|Overview|${TICKET_HEADING.inputs}|${TICKET_HEADING.completion}|完了の狙い|${TICKET_HEADING.workItems}|制約|Constraints$|根拠となる成果物と編集対象|新しく作る(?:実践の)?型|${PLAN_SCOPE_HEADINGS})`,
          "i",
        ).test(title);
    } else if (isPlan && heading.depth === 3) {
      // Findings are item-specific even when embedded in common instructions.
      if (FINDING_HEADINGS.test(title)) include = true;
      else if (APPROACH_HEADING.test(currentSection)) include = false;
    }
    if (heading.depth === 2) currentSection = title;
    start = offset;
  }
  if (include) parts.push(body.slice(start));
  return parts.join("\n");
}

// Exclude only prose clauses that explicitly say not to edit their paths. Do not blacklist
// protected filenames: a positive mention elsewhere or an explicit target must still reserve
// them. Keep inline code intact so punctuation in paths cannot split a clause.
// i18n-exempt: 人が日本語で書いた個票の文を読み取る語と記号。出力しない。
function scopeChangeText(text: string): string {
  const unchanged =
    /(?:変え(?:ない|ず)|(?:変更|編集|更新|修正)(?:し(?:ない|ません|なく)|せず)|触ら(?:ない|ず))(?:こと)?(?:が)?(?:\s*[（(][^（）()]*[）)])?\s*$/;
  const continuedAction = /(?:変更|編集|更新|修正|追加|削除)(?:し|して|する|します)(?:が)?\s*$/;
  const parts: string[] = [];
  let clause = "";
  const flush = () => {
    if (!unchanged.test(clause)) parts.push(clause);
    clause = "";
  };
  for (const [token] of text.matchAll(/`[^`\n]+`|[。;；\n|、,]|[^`。;；\n|、,]+|`/g)) {
    if (/^[。;；\n|]$/.test(token)) {
      flush();
    } else if (/^[、,]$/.test(token) && (unchanged.test(clause) || continuedAction.test(clause))) {
      // Split after a predicate, but keep comma-separated path lists with their predicate.
      flush();
    } else {
      clause += token;
    }
  }
  flush();
  return parts.join("\n");
}

// Root `name.ext` words are reserved only when the file exists or the extension is one that
// tasks commonly edit (source, documents, configuration, data, diagrams, scripts). Code words
// such as `it.fails` or `vi.mock` share the shape but not these extensions.
const KNOWN_ROOT_FILE_EXTENSIONS = new Set([
  ...["ts", "tsx", "mts", "cts", "js", "jsx", "mjs", "cjs", "d2", "mmd", "puml"],
  ...["md", "mdx", "txt", "rst", "adoc", "html", "htm", "css", "scss", "csv", "tsv"],
  ...["json", "jsonc", "json5", "yaml", "yml", "toml", "ini", "cfg", "conf", "xml", "lock"],
  ...["sh", "bash", "zsh", "ps1", "py", "rb", "go", "rs", "java", "kt", "c", "h", "cpp", "hpp"],
  ...["cs", "swift", "php", "sql", "vue", "svelte", "svg", "png", "jpg", "jpeg", "gif", "pdf"],
]);

function isRootFileCandidate(value: string, repoRoot: string): boolean {
  const extension = value.slice(value.lastIndexOf(".") + 1).toLowerCase();
  return KNOWN_ROOT_FILE_EXTENSIONS.has(extension) || existsSync(join(repoRoot, value));
}

// Short names of local branches, remote-tracking branches (with and without the remote), and
// tags. Returns undefined when Git cannot list refs so callers keep their previous behavior.
export function listGitRefNames(repoRoot: string): ReadonlySet<string> | undefined {
  if (refusedGitReason(repoRoot)) return undefined;
  const listed = spawnSync(
    "git",
    ["for-each-ref", "--format=%(refname)", "refs/heads", "refs/remotes", "refs/tags"],
    { cwd: repoRoot, env: gitEnvironment(), encoding: "utf8", timeout: 10_000 },
  );
  if (listed.error || listed.status !== 0) return undefined;
  const names = new Set<string>();
  for (const ref of listed.stdout.split("\n").filter(Boolean)) {
    const match = ref.match(/^refs\/(heads|remotes|tags)\/(.+)$/);
    if (!match) continue;
    names.add(match[2]!);
    if (match[1] === "remotes" && match[2]!.includes("/"))
      names.add(match[2]!.slice(match[2]!.indexOf("/") + 1));
  }
  return names;
}

// Per-item bookkeeping is already serialized by lifecycle and same-item locks.
export function isItemBookkeepingPath(path: string): boolean {
  return /(?:^|\/)execution\/(?:runs|exec|conventions)\/|(?:^|\/)controls\/project-register\/pjr-[^/]+\.md$/.test(
    path,
  );
}

export function inferChangeScope(params: {
  targets?: readonly string[];
  targetPath?: string;
  approach?: Approach;
  text?: string | readonly string[];
  projectId: string;
  repoRoot: string;
  catalogPath?: string;
  schedulePath?: string;
  documentPaths?: Record<string, string>;
  // Declared repositories for doc ids outside the project; defaults to the project's config.
  repoContext?: RepoResolverContext;
  // Git boundary for ref lookup, called at most once per repository; defaults to listing its refs.
  gitRefNames?: (repoRoot: string) => ReadonlySet<string> | undefined;
}): ChangeScope {
  const paths = new Set<string>();
  const broadPaths = new Set<string>();
  const ignoredBroadPaths = new Set<string>();
  let unresolved = false;
  const add = (path: string) => {
    const normalized = normalizeScopePath(path);
    if (!normalized) {
      unresolved = true;
      return;
    }
    if (!/(?:^|\/)generated(?:\/|$)/.test(normalized.split(":")[1]!)) {
      paths.add(normalized);
      if (isBroadScopePath(normalized, path, params.repoRoot)) broadPaths.add(normalized);
    }
  };
  const configPath = (path: string) => (isAbsolute(path) ? relative(params.repoRoot, path) : path);
  let index = params.documentPaths;
  let repoContext = params.repoContext;
  let repoIndexes: RepoDocIndexes | undefined;
  const targets = isAuthoringApproach(params.approach)
    ? params.targets?.slice(0, 1)
    : params.targets;
  // Commit permissions cover whole kata directories; reserve only the resolved task targets.
  for (const target of targets ?? []) {
    if (
      params.approach === "catalog-planning" &&
      /^domain:[\w-]+$/.test(target) &&
      params.catalogPath
    ) {
      // Every domain may also update the shared dct-index.yaml.
      add(configPath(params.catalogPath));
      continue;
    }
    if (
      params.approach === "strategy-planning" &&
      /^track:[\w-]+$/.test(target) &&
      params.schedulePath
    ) {
      const track = target.slice("track:".length);
      add(join(configPath(params.schedulePath), `sch-strategy-${track}.yaml`));
      add(join(configPath(params.schedulePath), `sch-track-${track}.yaml`));
      continue;
    }
    if (target.includes("/") || /\.(?:md|tsx?|jsx?|json|ya?ml)$/.test(target)) {
      add(target);
      continue;
    }
    if (params.targetPath && target === targets?.[0]) {
      add(params.targetPath);
      continue;
    }
    index ??= collectDocIndexEntries(join(params.repoRoot, "docs"), params.repoRoot);
    const indexed = index[target]?.replace(/:\d+$/, "");
    if (indexed) {
      add(indexed);
      continue;
    }
    // Doc ids of declared repositories resolve through the same rule as wikilinks; an ambiguous
    // id or an unavailable repository leaves the scope unknown instead of guessing a checkout.
    repoContext ??= repoResolverContextForProject(params.repoRoot, params.projectId);
    if (repoContext.repos.length > 0) {
      let repoPath: string | undefined;
      try {
        repoIndexes ??= collectRepoDocIndexes(repoContext);
        repoPath = resolveDocIdPath(target, index, repoContext, repoIndexes);
      } catch {
        unresolved = true;
        continue;
      }
      if (repoPath) {
        add(repoPath.replace(/:\d+$/, ""));
        continue;
      }
    }
    const kind = authoringKind(params.approach);
    if (kind) {
      add(authoredKataPath(target, kind));
      continue;
    }
    try {
      add(
        resolveDeliverableByDocId(
          params.catalogPath ?? "",
          params.projectId,
          target,
          params.repoRoot,
        ).info.resolvedPath,
      );
    } catch {
      unresolved = true;
    }
  }
  if (params.targetPath) add(params.targetPath);
  // Backticks support root files; prose supports src/foo.ts.
  const texts = typeof params.text === "string" ? [params.text] : (params.text ?? []);
  const body = texts
    .map((text) => scopeChangeText(withoutEnglishUnchangedPaths(scopeInputText(text))))
    .join("\n");
  // Look refs up lazily, once per repository. Both prose extractors use the same exclusion rule.
  const refNames = new Map<string, ReadonlySet<string> | undefined>();
  const hasGitRef = (root: string, value: string) => {
    if (!refNames.has(root)) refNames.set(root, (params.gitRefNames ?? listGitRefNames)(root));
    return refNames.get(root)?.has(value) ?? false;
  };
  let declaredRoots: string[] | undefined;
  // A ref name alone is not an edit declaration, but a same-named file or directory is. Tickets
  // also name branches that only a declared repository has; repositories not cloned are skipped.
  const isOnlyGitRefName = (value: string) => {
    if (existsSync(join(params.repoRoot, value))) return false;
    if (!declaredRoots) {
      const context =
        repoContext ?? repoResolverContextForProject(params.repoRoot, params.projectId);
      repoContext = context;
      declaredRoots = context.repos
        .map((repo) => resolveRepoCheckout(context, { kind: "repo", name: repo.name }).root)
        .filter((root) => existsSync(root));
    }
    if (declaredRoots.some((root) => existsSync(join(root, value)))) return false;
    return (
      hasGitRef(params.repoRoot, value) || declaredRoots.some((root) => hasGitRef(root, value))
    );
  };
  const addTextPath = (path: string) => {
    // The presence of bookkeeping paths in a generated plan must not make an otherwise unknown
    // implementation scope look known.
    if (isItemBookkeepingPath(path)) return;
    if (isOnlyGitRefName(path)) return;
    const normalized = normalizeScopePath(path);
    // A bare top-level directory in prose is often context, not an edit declaration. Keep
    // explicit targets and globs authoritative, even when they reserve the entire repository.
    if (normalized && isBroadScopePath(normalized, path, params.repoRoot) && !/[*?{[]/.test(path)) {
      ignoredBroadPaths.add(normalized);
      return;
    }
    add(path);
  };
  for (const match of body.matchAll(/`([^`\n]+)`/g)) {
    const value = match[1]!.replace(/#.*$|:\d+(?::\d+)?$/g, "");
    const isSlashPath = /^(?:[\w-]+:)?\.?\/?[\w@.-]+\/[\w@.*?{}[\]/-]*$/.test(value);
    const isRootFile =
      !isSlashPath &&
      /^[\w.-]+\.[a-z0-9]+$/i.test(value) &&
      isRootFileCandidate(value, params.repoRoot);
    if (isSlashPath || isRootFile) addTextPath(value);
  }
  // i18n-exempt: 本文のパスの前に来る区切りの記号を読み取る形。
  for (const match of body.matchAll(/(?:^|[\s`（(・])((?:[\w-]+:)?[\w@.-]+\/[\w@.*?{}[\]/-]*)/gm)) {
    // An English sentence can end right after a path; its period is not part of the path.
    const value = match[1]!.replace(/(?<=[\w*/])\.$/, "");
    // A slash in prose can also mean alternatives (executor/reporter). Accept filenames,
    // explicit directory/glob syntax, or an existing repository path rather than every slash.
    const normalized = normalizeScopePath(value);
    if (
      /\/[^/]*\.[\w]+$|\/$|[*?{[]/.test(value) ||
      (normalized?.startsWith("project:") &&
        existsSync(join(params.repoRoot, normalized.slice("project:".length))))
    )
      addTextPath(value);
  }
  // Ignore derived views even when their layout predates generated/. Keep candidates if Git
  // cannot verify ignore rules (for example, a project not yet initialized as a repository).
  const candidates = [...paths]
    .filter((path) => path.startsWith("project:"))
    .map((path) => path.slice("project:".length));
  if (candidates.length && !refusedGitReason(params.repoRoot)) {
    const ignored = spawnSync("git", ["check-ignore", "-z", "--stdin"], {
      cwd: params.repoRoot,
      env: gitEnvironment(),
      input: `${candidates.join("\0")}\0`,
      encoding: "utf8",
      timeout: 10_000,
    });
    if (!ignored.error && (ignored.status === 0 || ignored.status === 1))
      for (const path of ignored.stdout.split("\0").filter(Boolean))
        paths.delete(`project:${path}`);
  }
  for (const path of ignoredBroadPaths)
    if (!paths.has(path))
      process.stderr.write(
        `  [scope] warning: ignored broad prose path ${path}; specify a narrower path or declare targets / target_path for the whole directory\n`,
      );
  for (const path of broadPaths)
    if (paths.has(path))
      process.stderr.write(
        `  [scope] warning: broad change scope ${path} retained from a declared target or glob; overlapping runs will wait for integration\n`,
      );
  return { paths: [...paths].sort(), unknown: unresolved || paths.size === 0 };
}

export function scopeOverlap(a: ChangeScope, b: ChangeScope): string | undefined {
  if (a.readOnly || b.readOnly) return undefined;
  if (a.unknown || b.unknown) return "unknown scope (serialize)";
  for (const left of a.paths)
    for (const right of b.paths) {
      const root = (value: string) => (value.endsWith(":.") ? value.slice(0, -1) : `${value}/`);
      if (left === right || left.startsWith(root(right)) || right.startsWith(root(left)))
        return `${left} <> ${right}`;
    }
  return undefined;
}

export type Reservation = {
  item: string;
  scope: ChangeScope;
  state: "running" | "blocked";
  /** Items that found this reservation in their way and have not started since. */
  waiters?: ScopeWait[];
};

export function changeScopesDir(executionPath: string): string {
  return join(execLocksDir(executionPath), "change-scopes");
}

function readReservation(path: string): Reservation {
  return JSON.parse(readFileSync(path, "utf8")) as Reservation;
}

function writeReservation(path: string, record: Reservation): void {
  writeFileSync(`${path}.tmp`, JSON.stringify(record));
  renameSync(`${path}.tmp`, path);
}

/** Every reservation with the path of its lock. A file released while listing is skipped. */
export function readReservations(
  directory: string,
): { path: string; lockPath: string; record: Reservation }[] {
  if (!existsSync(directory)) return [];
  return readdirSync(directory)
    .filter((name) => /^[a-f0-9]{64}\.json$/.test(name))
    .flatMap((name) => {
      const path = join(directory, name);
      try {
        return [
          { path, lockPath: path.replace(/\.json$/, ".lock"), record: readReservation(path) },
        ];
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
        throw error;
      }
    });
}

/** True when the process recorded in the lock has exited; an unreadable owner proves nothing. */
export function lockOwnerExited(lockPath: string): boolean {
  if (!existsSync(lockPath)) return true;
  const pid = readLockOwner(lockPath)?.pid;
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return false;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "ESRCH";
  }
}

const INSPECTION_CACHE_MS = 5_000;

function blockedMessage(
  item: string,
  blocker: string,
  overlap: string,
  owner: ScopeOwnerInspection | undefined,
): string {
  const prefix = `[scope] ${item} blocked by unintegrated ${blocker}: ${overlap}`;
  const detail = owner ? ` (${owner.detail})` : "";
  if (owner?.removed)
    return (
      `${prefix}; ${blocker} is no longer in the schedule${detail}. ` +
      `If its changes are not needed, release the reservation with: ${owner.releaseCommand}`
    );
  return `${prefix}; resume/retry ${blocker} first${detail}`;
}

export type ChangeScopeLease = {
  waits: ScopeWait[];
  finish: (integrated: boolean) => Promise<void>;
  cancelPreparation: () => Promise<void>;
};

// The short registry mutex protects check+reserve as one operation, including across --join
// processes. Per-item heartbeat locks cover setup, agents, validation AND integration. Failed
// or crashed execution reservations remain barriers until that same item is retried/resumed, but
// only for the files the stopped run really changed, and not at all once nothing of it is left.
export class ChangeScopeGate {
  private readonly directory: string;
  private readonly waits = new Map<string, ScopeWait[]>();
  private readonly inspections = new Map<
    string,
    { at: number; owner: ScopeOwnerInspection | undefined }
  >();
  constructor(
    executionPath: string,
    private readonly policy: UnknownScopePolicy = "parallel",
    private readonly options: WaitOptions = {},
    // Items already in a terminal register status (rejected, done, ...) will never integrate.
    private readonly isTerminal: (item: string) => boolean = () => false,
    // Without an inspection, a stopped run keeps its whole scope until it is resumed.
    private readonly inspectOwner: (item: string) => ScopeOwnerInspection | undefined = () =>
      undefined,
  ) {
    this.directory = changeScopesDir(executionPath);
  }

  // A waiting item polls several times a second; do not run Git for every stopped owner each time.
  private inspect(item: string): ScopeOwnerInspection | undefined {
    const cached = this.inspections.get(item);
    if (cached && Date.now() - cached.at < INSPECTION_CACHE_MS) return cached.owner;
    const owner = this.inspectOwner(item);
    this.inspections.set(item, { at: Date.now(), owner });
    return owner;
  }

  /** Removes the reservation of a run that ended without leaving anything to integrate or resume. */
  private releaseAbandoned(item: string, recordPath: string, lockPath: string): boolean {
    if (isLiveLock(lockPath, this.options.staleMs) || !lockOwnerExited(lockPath)) return false;
    if (!this.inspect(item)?.releasable) return false;
    if (!tryRemoveStaleLock(lockPath, this.options.staleMs)) return false;
    rmSync(recordPath, { force: true });
    process.stdout.write(
      `  [scope] released: ${item} — its run ended and left no worktree, task branch, or running/stopped state\n`,
    );
    return true;
  }

  /** The overlap with the files a stopped run still holds, or with its whole scope when unknown. */
  private remainingOverlap(
    scope: ChangeScope,
    record: Reservation,
    lockPath: string,
  ): string | undefined {
    const estimated = scopeOverlap(scope, record.scope);
    // A process that only stopped its heartbeat (a suspended machine) may still change files.
    if (!estimated || !lockOwnerExited(lockPath)) return estimated;
    const changes = this.inspect(record.item)?.changes();
    if (!changes) return estimated;
    return changes.length ? scopeOverlap(scope, { paths: changes, unknown: false }) : undefined;
  }

  private updateWaiters(path: string, record: Reservation, item: string, overlap?: string): void {
    const waiters = record.waiters ?? [];
    const previous = waiters.find((waiter) => waiter.item === item);
    if (previous?.overlap === overlap) return;
    const others = waiters.filter((waiter) => waiter.item !== item);
    const at = previous?.at ?? new Date().toISOString();
    writeReservation(path, {
      ...record,
      waiters: overlap ? [...others, { item, blocker: record.item, overlap, at }] : others,
    });
  }

  private async registry<T>(action: () => T): Promise<T> {
    mkdirSync(this.directory, { recursive: true });
    let handle: LockHandle | null;
    while (
      !(handle = tryAcquireLock(
        join(this.directory, "registry.lock"),
        { actor: "change-scope" },
        this.options,
      ))
    )
      await delay(this.options.pollMs ?? 200);
    try {
      return action();
    } finally {
      releaseLock(handle);
    }
  }

  async tryAcquire(item: string, scope: ChangeScope): Promise<ChangeScopeLease | null> {
    return this.registry(() => {
      const effective = { ...scope, unknown: scope.unknown && this.policy === "serialize" };
      const key = createHash("sha256").update(item).digest("hex");
      const recordPath = join(this.directory, `${key}.json`);
      const lockPath = join(this.directory, `${key}.lock`);
      let prior: Reservation | undefined;
      if (existsSync(recordPath)) {
        prior = readReservation(recordPath);
        if (this.releaseAbandoned(item, recordPath, lockPath)) prior = undefined;
        // 宣言する前の run が残した範囲は、調べるだけの run には引き継がない。
        if (prior && !effective.readOnly) {
          effective.paths = [...new Set([...prior.scope.paths, ...effective.paths])];
          effective.unknown ||= prior.scope.unknown;
        }
      }
      for (const { path, lockPath: reservationLock, record } of readReservations(this.directory)) {
        const live = isLiveLock(reservationLock, this.options.staleMs);
        const own = record.item === item;
        if (own && !live) continue;
        if (!live && record.state === "blocked" && this.isTerminal(record.item)) {
          rmSync(path, { force: true });
          continue;
        }
        if (!live && this.releaseAbandoned(record.item, path, reservationLock)) continue;
        const overlap = own
          ? "same item"
          : live
            ? scopeOverlap(effective, record.scope)
            : this.remainingOverlap(effective, record, reservationLock);
        if (!own) this.updateWaiters(path, record, item, overlap);
        if (!overlap) continue;
        const waits = this.waits.get(item) ?? [];
        if (!waits.some((wait) => wait.blocker === record.item && wait.overlap === overlap)) {
          const wait = { item, blocker: record.item, overlap, at: new Date().toISOString() };
          waits.push(wait);
          this.waits.set(item, waits);
          appendFileSync(join(this.directory, "waits.jsonl"), `${JSON.stringify(wait)}\n`);
          process.stdout.write(`  [scope] waiting: ${item} — ${record.item}: ${overlap}\n`);
        }
        if (record.state === "blocked" || !live)
          throw new ChangeScopeBlockedError(
            blockedMessage(item, record.item, overlap, this.inspect(record.item)),
          );
        return null;
      }
      const handle = tryAcquireLock(lockPath, { actor: "change-scope", label: item }, this.options);
      if (!handle) return null;
      try {
        const waiters = prior?.waiters;
        writeReservation(recordPath, { item, scope: effective, state: "running", waiters });
      } catch (error) {
        releaseLock(handle);
        throw error;
      }
      const waits = this.waits.get(item) ?? [];
      this.waits.delete(item);
      let finished = false;
      const finish = async (integrated: boolean, preparationFailed = false) => {
        await this.registry(() => {
          if (finished) return;
          if (readLockOwner(lockPath)?.token !== handle.token) {
            releaseLock(handle);
            finished = true;
            return;
          }
          this.inspections.delete(item);
          // Other items may have started waiting since this reservation was written.
          const waiters = existsSync(recordPath) ? readReservation(recordPath).waiters : undefined;
          // A failed retry must not erase an older unintegrated run's reservation.
          if (preparationFailed && prior) writeReservation(recordPath, { ...prior, waiters });
          else if (integrated || preparationFailed) rmSync(recordPath, { force: true });
          else writeReservation(recordPath, { item, scope: effective, state: "blocked", waiters });
          releaseLock(handle);
          finished = true;
        });
      };
      return {
        waits,
        finish: (integrated) => finish(integrated),
        cancelPreparation: () => finish(false, true),
      };
    });
  }

  async acquire(item: string, scope: ChangeScope): Promise<ChangeScopeLease> {
    while (true) {
      const lease = await this.tryAcquire(item, scope);
      if (lease) return lease;
      await delay(this.options.pollMs ?? 200);
    }
  }

  /**
   * Releases, on request, the reservation of a task that left the schedule or left nothing behind.
   * Worktrees and branches stay. Any other task has to be resumed and integrated instead.
   */
  async release(item: string): Promise<{ released: boolean; message: string }> {
    return this.registry(() => {
      const refuse = (message: string) => ({ released: false, message });
      const found = readReservations(this.directory).find(({ record }) => record.item === item);
      if (!found) return refuse(`no reservation of ${item}`);
      if (isLiveLock(found.lockPath, this.options.staleMs))
        return refuse(`${item} is running; wait for it or stop it first`);
      const owner = this.inspectOwner(item);
      if (!owner?.releasable && !owner?.removed)
        return refuse(
          `${item} was not released (${owner?.detail ?? "its state is unknown"}); ` +
            `resume ${item} and integrate it`,
        );
      if (!tryRemoveStaleLock(found.lockPath, this.options.staleMs))
        return refuse(`the lock of ${item} may still be in use; try again later`);
      rmSync(found.path, { force: true });
      return { released: true, message: `released the reservation of ${item} (${owner.detail})` };
    });
  }

  async clearIntegrated(item: string): Promise<void> {
    await this.registry(() => {
      const key = createHash("sha256").update(item).digest("hex");
      // Batch leases are released by the worker. Standalone schedule resumes run under the
      // exclusive project lock and clear the retained failure barrier after integration.
      if (!isLiveLock(join(this.directory, `${key}.lock`), this.options.staleMs))
        rmSync(join(this.directory, `${key}.json`), { force: true });
    });
  }
}

export function appendScopeWaitNotes(
  planPath: string,
  waits: readonly ScopeWait[] | undefined,
): void {
  if (!waits?.length || !existsSync(planPath)) return;
  const plan = readFileSync(planPath, "utf8");
  // Convention expansion and checkpoint discovery require the snapshot reference to remain
  // the final paragraph. Insert runner notes before it, including for legacy plan references.
  const t = execTranslator(execOutputLocale());
  const notes = `## ${t("scope.waits")}\n\n${waits.map((wait) => `- ${t("scope.wait", wait)}`).join("\n")}\n`;
  writeFileSync(planPath, insertBeforePlanConventions(plan, notes));
}

export function scopePlanMetadata(text: string): { targets?: string[]; approach?: Approach } {
  const metadata = readSpecdojoNamespace(text);
  return {
    targets: Array.isArray(metadata.targets)
      ? metadata.targets.filter((v): v is string => typeof v === "string")
      : undefined,
    approach: metadata.approach as Approach | undefined,
  };
}
