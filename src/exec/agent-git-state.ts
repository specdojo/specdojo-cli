import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { windowsGitHome } from "../shared/git-home.js";
import { gitEnvironment, gitResultInSnapshotRepository } from "../shared/git.js";
import {
  describeGitPointerChange,
  gitPointerChanged,
  gitPointerRepairHint,
  readGitPointer,
  refuseGitEverywhere,
  refusedGitReason,
  refuseGitIn,
  refuseGitInCommonDir,
  type GitPointerSnapshot,
} from "../shared/git-pointer.js";
import type { OutputLocale } from "../shared/output-locale.js";
import {
  isTrustedLefthookPathChange,
  mainLefthookDigests,
  parseLefthookHook,
  type LefthookHook,
} from "./lefthook-hook-path.js";
import { execTranslator } from "./messages/index.js";
import { gitResult } from "./worktree.js";

/** Tips of `refs/heads` and `refs/tags` by full ref name; null when they could not be read. */
type RefTips = Readonly<Record<string, string>> | null;

/** Field reported when `.git` or the Git directory it names changed; Git is not run after it. */
export const GIT_DIR_FIELD = "git-dir";

/** Field reported when the global config changed; Git is not run in any repository after it. */
export const GLOBAL_CONFIG_FIELD = "global-config";

export type AgentGitStateSnapshot = Readonly<{
  /** Where `.git` points, read from files before any Git command of the snapshot. */
  pointer: GitPointerSnapshot;
  head: string;
  localConfig: string;
  refs: RefTips;
  /** Stash entries (`[commit, reflog subject]`), newest first. */
  stash: ReadonlyArray<readonly [string, string]>;
  /** Digest per file of the hooks directory; null when the directory could not be resolved. */
  hooks: Readonly<Record<string, string>> | null;
  /** Hooks (same names as `hooks`) that hold the path of a lefthook binary, with that path. */
  lefthookHooks: Readonly<Record<string, LefthookHook>>;
  /** Digest per platform package of the lefthook binaries in the main working tree. */
  lefthookBinaries: Readonly<Record<string, string>>;
  /** Worktrees the agent works in: a lefthook binary in them is never trusted. */
  agentRoots: readonly string[];
  /** Digest of `info/attributes` and `info/exclude`; null when the paths could not be resolved. */
  info: Readonly<Record<string, string>> | null;
  /** Index flag (`git ls-files -v`) per path that is assume-unchanged or skip-worktree. */
  indexFlags: Readonly<Record<string, string>> | null;
  /** Digest only: the values of the global config are neither kept nor printed. */
  globalConfig: string;
  /** Unix seconds; reflog entries older than this were not written during the agent run. */
  capturedAt: number;
}>;

function commandSnapshot(repoRoot: string, args: string[]): string {
  const result = gitResult(repoRoot, args);
  const stdout = typeof result.stdout === "string" ? result.stdout : "";
  const stderr = typeof result.stderr === "string" ? result.stderr.trim() : "";
  return JSON.stringify({ status: result.status, stdout, stderr });
}

/**
 * How the config and the refs are read. Before the agent runs, and after it while nothing is found,
 * Git runs in the working tree as usual. Once `.git` or the global config is known to have changed,
 * the repository the snapshot names is read instead, so Git follows nothing the agent wrote.
 */
type GitReader = { cwd: string; run: (args: string[]) => ReturnType<typeof gitResult> };

function workingTreeReader(repoRoot: string): GitReader {
  return { cwd: repoRoot, run: (args) => gitResult(repoRoot, args) };
}

function snapshotReader(repoRoot: string, pointer: GitPointerSnapshot): GitReader {
  return {
    cwd: pointer.gitDir || repoRoot,
    run: (args) => gitResultInSnapshotRepository(pointer, args),
  };
}

// Variables that `git branch --track`, `git push -u` and `git remote add` write. The local config
// is shared by every worktree, so the user or another run can write them while the agent runs.
const TRACKING_BRANCH_VARIABLES = new Set(["remote", "merge", "rebase"]);
const ADDED_REMOTE_VARIABLES = new Set(["url", "fetch", "tagopt"]);
// `gh` records which remote is the base repository, on a remote that already exists. Git itself
// never reads the variable.
const GH_RESOLVED_VARIABLE = "gh-resolved";

type ConfigValues = ReadonlyMap<string, readonly string[]>;

function configKey(entry: string): string {
  const separator = entry.indexOf("\n");
  return separator === -1 ? entry : entry.slice(0, separator);
}

function configValues(entries: readonly string[]): ConfigValues {
  const values = new Map<string, string[]>();
  for (const entry of entries) {
    const key = configKey(entry);
    values.set(key, [...(values.get(key) ?? []), entry.slice(key.length)]);
  }
  return values;
}

type ConfigSide = { values: ConfigValues; refs: RefTips };

/** Unreadable refs count as "exists", so that the stricter comparison applies. */
function branchExists(refs: RefTips, name: string): boolean {
  return refs === null || Object.hasOwn(refs, `refs/heads/${name}`);
}

/**
 * Whether a difference in `key` is ordinary parallel work rather than something an agent must not
 * change: a tracking branch created or deleted, a remote added, or the note `gh` keeps on a remote.
 * Everything else is compared, including the URL of an existing remote, push destinations, commands
 * run by fetch or push, and the upstream of a branch that exists before and after the agent.
 */
function isParallelWorkChange(key: string, before: ConfigSide, after: ConfigSide): boolean {
  const match = /^(branch|remote)\.(.+)\.([^.]+)$/s.exec(key);
  if (!match) return false;
  const [, section, name, variable] = match as unknown as [string, string, string, string];
  const prefix = key.slice(0, -variable.length);
  const present = (side: ConfigSide): boolean =>
    [...side.values.keys()].some((candidate) => candidate.startsWith(prefix));
  if (section === "remote") {
    if (variable === GH_RESOLVED_VARIABLE) return true;
    return !present(before) && ADDED_REMOTE_VARIABLES.has(variable);
  }
  // VS Code records the merge base after it discovers a branch created for an exec worktree.
  if (variable === "vscode-merge-base") return true;
  // PJR-A4ZY: only a branch created or deleted while the agent ran has its section written as a
  // whole. A branch that stays is where `git push` and `git pull` go, so its upstream is compared.
  if (branchExists(before.refs, name) && branchExists(after.refs, name)) return false;
  if (!present(after)) return true;
  return !before.values.has(key) && TRACKING_BRANCH_VARIABLES.has(variable);
}

function localConfigSnapshot(reader: GitReader): string {
  // `--includes`: values of the files the local config includes are part of what Git applies, and
  // such a file can sit in the worktree, where an agent may edit it without running Git.
  const result = reader.run(["config", "--local", "--includes", "--null", "--list"]);
  const stdout = typeof result.stdout === "string" ? result.stdout : "";
  const stderr = typeof result.stderr === "string" ? result.stderr.trim() : "";
  if (result.status !== 0) return JSON.stringify({ status: result.status, stdout, stderr });

  // Preserve order and duplicates because duplicate scalar settings can be order-sensitive, and
  // changing them must remain detectable.
  const entries = stdout.split("\0").filter((entry) => entry !== "");
  return JSON.stringify({ status: result.status, entries });
}

type ConfigSnapshot = Pick<AgentGitStateSnapshot, "localConfig" | "refs">;

/** Entries of both snapshots without the differences that parallel work makes. */
function guardedConfigEntries(before: ConfigSnapshot, after: ConfigSnapshot): [string[], string[]] {
  const beforeEntries = localConfigEntries(before.localConfig);
  const afterEntries = localConfigEntries(after.localConfig);
  const beforeSide = { values: configValues(beforeEntries), refs: before.refs };
  const afterSide = { values: configValues(afterEntries), refs: after.refs };
  const guarded = (list: readonly string[]): string[] =>
    list.filter((entry) => !isParallelWorkChange(configKey(entry), beforeSide, afterSide));
  return [guarded(beforeEntries), guarded(afterEntries)];
}

/** False when the config could not be read. */
function hasConfigEntries(snapshot: Pick<ConfigSnapshot, "localConfig">): boolean {
  return snapshot.localConfig.includes('"entries"');
}

function localConfigChanged(before: ConfigSnapshot, after: ConfigSnapshot): boolean {
  if (before.localConfig === after.localConfig) return false;
  // Without entries on both sides (the config could not be read) any difference counts.
  if (!hasConfigEntries(before) || !hasConfigEntries(after)) return true;
  const [guardedBefore, guardedAfter] = guardedConfigEntries(before, after);
  return JSON.stringify(guardedBefore) !== JSON.stringify(guardedAfter);
}

// Keys whose change cannot make Git start a program: the identity an agent sets by mistake, and
// the upstream of a branch. A change to any other key is found before the other checks run Git.
const INERT_CONFIG_KEY =
  /^(?:user\.(?:name|email)|branch\..+\.(?:remote|merge|rebase|description))$/su;

/** Whether the guarded difference is limited to keys that name no program and no file Git reads. */
function onlyInertConfigKeysChanged(before: ConfigSnapshot, after: ConfigSnapshot): boolean {
  if (!hasConfigEntries(before) || !hasConfigEntries(after)) return false;
  const [guardedBefore, guardedAfter] = guardedConfigEntries(before, after);
  const remaining = [...guardedBefore];
  const changed: string[] = [];
  for (const entry of guardedAfter) {
    const index = remaining.indexOf(entry);
    if (index === -1) changed.push(configKey(entry));
    else remaining.splice(index, 1);
  }
  changed.push(...remaining.map(configKey));
  // Without a changed key only the order differs, which can change the value that applies.
  return changed.length > 0 && changed.every((key) => INERT_CONFIG_KEY.test(key));
}

function readerStdout(reader: GitReader, args: string[]): string | null {
  const result = reader.run(args);
  return result.status === 0 && typeof result.stdout === "string" ? result.stdout : null;
}

function gitStdout(repoRoot: string, args: string[]): string | null {
  return readerStdout(workingTreeReader(repoRoot), args);
}

function digest(value: string | Uint8Array): string {
  return createHash("sha256").update(value).digest("hex");
}

function refTips(reader: GitReader): RefTips {
  const format = "--format=%(refname)%00%(objectname)";
  const stdout = readerStdout(reader, ["for-each-ref", format, "refs/heads", "refs/tags"]);
  if (stdout === null) return null;
  const tips: Record<string, string> = {};
  for (const line of stdout.split("\n")) {
    const [name, oid] = line.split("\0");
    if (name && oid) tips[name] = oid;
  }
  return tips;
}

function stashEntries(repoRoot: string): Array<readonly [string, string]> {
  // The stash stack is shared by every worktree. Without a stash the output is empty.
  const stdout = gitStdout(repoRoot, ["stash", "list", "--format=%H%x00%gs"]) ?? "";
  return stdout
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => {
      const [oid = "", subject = ""] = line.split("\0");
      return [oid, subject] as const;
    });
}

// Files Git can run as hooks: the hooks directory that applies to the agent's cwd (the shared
// `.git/hooks`, or `core.hooksPath`). Git runs a hook by its exact name, so `*.sample` files and
// the `<name>.old` copies a hook manager leaves when it replaces a hook (lefthook) never run.
// Content and the executable bit are compared, not timestamps, so reinstalling the same hooks
// (`lefthook install`) is no change. The path of the lefthook binary inside a hook may change under
// the conditions of `isTrustedLefthookPathChange`.
const NEVER_RUN_HOOK_FILE = /\.(?:sample|old)$/u;

type HookState = Pick<AgentGitStateSnapshot, "hooks" | "lefthookHooks">;

function hookState(repoRoot: string): HookState {
  const path = gitStdout(repoRoot, ["rev-parse", "--git-path", "hooks"])?.trim();
  if (!path) return { hooks: null, lefthookHooks: {} };
  const directory = resolve(repoRoot, path);
  const digests: Record<string, string> = {};
  const lefthookHooks: Record<string, LefthookHook> = {};
  let names: string[];
  try {
    names = readdirSync(directory).sort();
  } catch {
    return { hooks: digests, lefthookHooks };
  }
  for (const name of names) {
    if (NEVER_RUN_HOOK_FILE.test(name)) continue;
    try {
      const file = join(directory, name);
      const stats = statSync(file);
      if (!stats.isFile()) continue;
      const executable = (stats.mode & 0o111) !== 0 ? "x" : "-";
      const content = readFileSync(file);
      digests[name] = `${executable}:${digest(content)}`;
      const lefthook = parseLefthookHook(content);
      if (lefthook) lefthookHooks[name] = lefthook;
    } catch {
      digests[name] = "unreadable";
    }
  }
  return { hooks: digests, lefthookHooks };
}

// PJR-A4ZY: `info/attributes` and `info/exclude` are shared by every worktree and are not versioned.
// Attributes choose the filter, diff and merge drivers Git runs; an exclude pattern hides a file
// from `git status`, and so from the checks the runner makes before it commits. Neither a run nor
// the runner writes them.
const INFO_FILES = ["info/attributes", "info/exclude"] as const;

function infoDigests(reader: GitReader): Record<string, string> | null {
  const digests: Record<string, string> = {};
  for (const name of INFO_FILES) {
    const path = readerStdout(reader, ["rev-parse", "--git-path", name])?.trim();
    if (!path) return null;
    try {
      digests[name] = digest(readFileSync(resolve(reader.cwd, path)));
    } catch {
      // A file that does not exist (or cannot be read) has no entry.
    }
  }
  return digests;
}

// PJR-A4ZY: the index belongs to one worktree, so parallel work does not touch it. Its
// assume-unchanged and skip-worktree bits make Git report a changed file as unchanged, which hides
// an edit from the checks the runner makes with `git status`. What is staged is not compared: the
// runner stages everything itself before it commits, and reading commands refresh the index file.
function indexFlags(repoRoot: string): Record<string, string> | null {
  const stdout = gitStdout(repoRoot, ["ls-files", "-v", "-z"]);
  if (stdout === null) return null;
  const flags: Record<string, string> = {};
  for (const entry of stdout.split("\0")) {
    const tag = entry.slice(0, 1);
    // `S`: skip-worktree. A lowercase tag: assume-unchanged.
    if (tag === "S" || /^[a-z]$/u.test(tag)) flags[entry.slice(2)] = tag;
  }
  return flags;
}

// PJR-XAPV: VS Code rewrites the global `credential.helper` each time it reconnects to a Dev
// Container. Only the commit of the VS Code server and the UUID of the connection differ, so both
// are masked before the digest is taken. The home directory and the rest of the command stay in
// the digest: any other shape, any other key, and adding or removing the helper still change it.
const VSCODE_CREDENTIAL_HELPER =
  /^(!f\(\) \{ (?:\/[\w.-]+)+\/\.vscode-server\/bin\/)[0-9a-f]{40}(\/node \/tmp\/vscode-remote-containers-)[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}(\.js git-credential-helper \$\*; \}; f)$/u;
const CREDENTIAL_HELPER_ENTRY = "credential.helper\n";

function maskReconnectValues(entry: string): string {
  if (!entry.startsWith(CREDENTIAL_HELPER_ENTRY)) return entry;
  const value = entry.slice(CREDENTIAL_HELPER_ENTRY.length);
  return CREDENTIAL_HELPER_ENTRY + value.replace(VSCODE_CREDENTIAL_HELPER, "$1<commit>$2<uuid>$3");
}

/**
 * The files Git reads as the global config. `GIT_CONFIG_GLOBAL` replaces the usual two, even when
 * it is empty. Without it Git reads `$XDG_CONFIG_HOME/git/config` and then `~/.gitconfig`, both of
 * them, while `git config --global --list` lists only the second when both exist.
 */
function globalConfigFiles(repoRoot: string): string[] {
  const { GIT_CONFIG_GLOBAL, XDG_CONFIG_HOME, HOME } = gitEnvironment();
  if (GIT_CONFIG_GLOBAL !== undefined) {
    return GIT_CONFIG_GLOBAL === "" ? [] : [resolve(repoRoot, GIT_CONFIG_GLOBAL)];
  }
  // Git for Windows derives HOME when it is not set; elsewhere Git then has no home directory.
  const home = process.platform === "win32" ? windowsGitHome(process.env) : HOME;
  const xdg = XDG_CONFIG_HOME || (home === undefined ? undefined : `${home}/.config`);
  return [
    ...(xdg === undefined ? [] : [resolve(repoRoot, `${xdg}/git/config`)]),
    ...(home === undefined ? [] : [resolve(repoRoot, `${home}/.gitconfig`)]),
  ];
}

/** A file that does not exist counts like an empty one: Git applies the same values. */
function globalConfigDigest(repoRoot: string, reader: GitReader): string {
  const files = globalConfigFiles(repoRoot).map((file) => {
    if (!existsSync(file)) return { status: 0, stdout: "" };
    const result = reader.run(["config", "--file", file, "--includes", "--null", "--list"]);
    const output = typeof result.stdout === "string" ? result.stdout : "";
    const stdout = output.split("\0").map(maskReconnectValues).join("\0");
    return { status: result.status, stdout };
  });
  return digest(JSON.stringify(files));
}

// Reflog subjects of the ways a branch ordinarily moves while an agent runs: a Git command working
// in the worktree where the branch is checked out, the creation of a branch, and the ref updates
// the SpecDojo runner labels (`exec: ...`, `specdojo: ...`). `git branch -f` ("branch: Reset to"),
// a local push ("update by push"), `git fetch <src>:<branch>` and a bare `git update-ref` (empty
// subject) move a branch from outside its worktree and are not in this list.
const ORDINARY_BRANCH_MOVE =
  /^(?:(?:commit|merge|pull|rebase|cherry-pick|revert|am|reset)(?=[ :(])|branch: Created from |(?:exec|specdojo)(?=[ :]))/u;

/**
 * Reflog subjects of the entries written to `ref` since the snapshot, newest first. Empty when the
 * repository keeps no reflog for the ref; such a move cannot be told apart from parallel work.
 */
function reflogSubjectsSince(
  repoRoot: string,
  ref: string,
  beforeTip: string,
  capturedAt: number,
): string[] {
  const format = "--format=%H%x00%gd%x00%gs";
  const stdout = gitStdout(repoRoot, ["log", "-g", "--date=unix", format, ref, "--"]) ?? "";
  const subjects: string[] = [];
  for (const line of stdout.split("\n")) {
    if (line === "") continue;
    const [oid = "", selector = "", subject = ""] = line.split("\0");
    const written = Number(/@\{(\d+)\}$/u.exec(selector)?.[1] ?? Number.NaN);
    if (oid === beforeTip || written < capturedAt) break;
    subjects.push(subject);
  }
  return subjects;
}

function shortOid(oid: string | undefined): string {
  return oid ? oid.slice(0, 12) : "(deleted)";
}

function refsUnreadableLine(before: RefTips, after: RefTips): string[] | null {
  if (before !== null && after !== null) return null;
  return before === after ? [] : ["git for-each-ref failed"];
}

/**
 * Branches moved in a way parallel work does not move them. Created and deleted branches are not
 * reported: runs create and delete `exec/` branches all the time, and people do the same.
 */
function branchFindings(
  repoRoot: string,
  before: AgentGitStateSnapshot,
  after: AgentGitStateSnapshot,
): string[] {
  const unreadable = refsUnreadableLine(before.refs, after.refs);
  if (unreadable) return unreadable;
  const findings: string[] = [];
  for (const [ref, tip] of Object.entries(before.refs ?? {})) {
    const moved = after.refs?.[ref];
    if (!ref.startsWith("refs/heads/") || moved === undefined || moved === tip) continue;
    const foreign = reflogSubjectsSince(repoRoot, ref, tip, before.capturedAt).filter(
      (subject) => !ORDINARY_BRANCH_MOVE.test(subject),
    );
    if (foreign.length === 0) continue;
    const subjects = [...new Set(foreign)].map((subject) => JSON.stringify(subject)).join(", ");
    findings.push(`${ref}: ${shortOid(tip)} -> ${shortOid(moved)} (reflog: ${subjects})`);
  }
  return findings;
}

/** Tags that existed before and were moved or deleted. New tags (a release, a fetch) are not. */
function tagFindings(before: AgentGitStateSnapshot, after: AgentGitStateSnapshot): string[] {
  const unreadable = refsUnreadableLine(before.refs, after.refs);
  if (unreadable) return unreadable;
  return Object.entries(before.refs ?? {})
    .filter(([ref, tip]) => ref.startsWith("refs/tags/") && after.refs?.[ref] !== tip)
    .map(([ref, tip]) => `${ref}: ${shortOid(tip)} -> ${shortOid(after.refs?.[ref])}`);
}

function headBranch(head: string): string | null {
  const ref = commandStdout(head.split("\n")[1] ?? "");
  return ref.startsWith("refs/heads/") ? ref.slice("refs/heads/".length) : null;
}

/**
 * Stash entries added from the branch of the agent's worktree (`WIP on <branch>: ...`,
 * `On <branch>: ...`). The stack is shared, so entries added elsewhere and entries removed
 * (a pop or drop by a person or the runner) are not reported.
 */
function stashFindings(before: AgentGitStateSnapshot, after: AgentGitStateSnapshot): string[] {
  const branch = headBranch(before.head);
  if (branch === null) return [];
  const known = new Set(before.stash.map(([oid]) => oid));
  return after.stash
    .filter(
      ([oid, subject]) =>
        !known.has(oid) &&
        (subject.startsWith(`WIP on ${branch}:`) || subject.startsWith(`On ${branch}:`)),
    )
    .map(([oid, subject]) => `+ ${shortOid(oid)} ${subject}`);
}

type NamedValues = Readonly<Record<string, string>> | null;

/** Names added (`+`), removed (`-`) or changed (`~`); `unreadable` when only one side was read. */
function namedValueFindings(before: NamedValues, after: NamedValues, unreadable: string): string[] {
  if (before === null || after === null) return before === after ? [] : [unreadable];
  const earlier: Readonly<Record<string, string | undefined>> = before;
  const later: Readonly<Record<string, string | undefined>> = after;
  const names = [...new Set([...Object.keys(earlier), ...Object.keys(later)])].sort();
  return names.flatMap((name) => {
    const [was, is] = [earlier[name], later[name]];
    if (was === is) return [];
    return [`${was === undefined ? "+" : is === undefined ? "-" : "~"} ${name}`];
  });
}

function hookFindings(before: AgentGitStateSnapshot, after: AgentGitStateSnapshot): string[] {
  const unreadable = "git rev-parse --git-path hooks failed";
  if (before.hooks === null || after.hooks === null) {
    return namedValueFindings(before.hooks, after.hooks, unreadable);
  }
  const later: Record<string, string> = { ...after.hooks };
  for (const [name, was] of Object.entries(before.hooks)) {
    const is = later[name];
    // The first character is the executable bit, which must not change along with the path.
    if (is === undefined || is === was || is[0] !== was[0]) continue;
    const pathOnly = isTrustedLefthookPathChange(
      before.lefthookHooks[name],
      after.lefthookHooks[name],
      before.lefthookBinaries,
      before.agentRoots,
    );
    if (pathOnly) later[name] = was;
  }
  return namedValueFindings(before.hooks, later, unreadable);
}

function infoFindings(before: AgentGitStateSnapshot, after: AgentGitStateSnapshot): string[] {
  return namedValueFindings(before.info, after.info, "git rev-parse --git-path info failed");
}

function indexFindings(before: AgentGitStateSnapshot, after: AgentGitStateSnapshot): string[] {
  return namedValueFindings(before.indexFlags, after.indexFlags, "git ls-files -v failed");
}

/** What changed outside HEAD and the local config, as lines per field (empty: unchanged). */
function sharedStateFindings(
  repoRoot: string,
  before: AgentGitStateSnapshot,
  after: AgentGitStateSnapshot,
): Array<readonly [field: string, lines: string[]]> {
  return [
    ["branches", branchFindings(repoRoot, before, after)],
    ["tags", tagFindings(before, after)],
    ["stash", stashFindings(before, after)],
    ["hooks", hookFindings(before, after)],
    ["info", infoFindings(before, after)],
    ["index", indexFindings(before, after)],
  ];
}

// Agent は成果物だけを編集し、commit と Git 設定変更は親 runner が管理する。
// agent の cwd で解決した linked worktree の HEAD と、共有 local config のうち並行の作業が
// 普通に変えるもの（isParallelWorkChange）を除いた設定を agent 起動前後で比較し、provider の権限設定をすり抜けた
// Git 操作も merge や親検証より前に検知する。
// PJR-JTFM: 全 worktree が共有する branch・tag・stash・hook と global の設定も比べる。並行の run・
// runner・人が普通に変えるものは、各 `*Findings` の基準で除く。
// PJR-A4ZY: local config が include するファイルの値、`info/attributes`・`info/exclude`、index の
// assume-unchanged・skip-worktree も比べる。
// PJR-V4KJ: 複数のリポジトリの run では、agentRoots に agent が使う全 worktree を渡す。
export function captureAgentGitStateSnapshot(
  repoRoot: string,
  agentRoots: readonly string[] = [repoRoot],
): AgentGitStateSnapshot {
  // `.git` の指す先は、Git を流す前に読む。
  const pointer = readGitPointer(repoRoot);
  const reader = workingTreeReader(repoRoot);
  const hooks = hookState(repoRoot);
  const lefthookPackages = Object.values(hooks.lefthookHooks).map((hook) => hook.packageName);
  const snapshot: AgentGitStateSnapshot = {
    pointer,
    head: [
      commandSnapshot(repoRoot, ["rev-parse", "--verify", "HEAD"]),
      commandSnapshot(repoRoot, ["symbolic-ref", "-q", "HEAD"]),
    ].join("\n"),
    localConfig: localConfigSnapshot(reader),
    refs: refTips(reader),
    stash: stashEntries(repoRoot),
    ...hooks,
    lefthookBinaries: mainLefthookDigests(repoRoot, lefthookPackages),
    agentRoots,
    info: infoDigests(reader),
    indexFlags: indexFlags(repoRoot),
    globalConfig: globalConfigDigest(repoRoot, reader),
    capturedAt: Math.floor(Date.now() / 1000),
  };
  rememberRunConfigBaseline(repoRoot, snapshot);
  return snapshot;
}

/** What the check before the other Git commands read of the config every worktree shares. */
type SharedConfigState = Pick<AgentGitStateSnapshot, "localConfig" | "refs" | "info">;

// PJR-WNF1: the state as it was when this process first read it in a working tree, which is before
// the first agent of a run starts there. A run compares `.git`, the global config and the shared
// config with it again right before it commits and integrates: an agent of another run, or anything
// else, can write the config while this run waits for no agent (parent validations, hooks, locks),
// and the comparison after an agent misses that. The first reading is kept for the life of the
// process, so a later agent's snapshot, taken after such a change, does not replace it.
const runConfigBaselines = new Map<string, AgentGitStateSnapshot>();

function rememberRunConfigBaseline(repoRoot: string, baseline: AgentGitStateSnapshot): void {
  const root = resolve(repoRoot);
  // A reading made while Git is refused holds no config to compare with.
  if (runConfigBaselines.has(root) || refusedGitReason(repoRoot) !== undefined) return;
  runConfigBaselines.set(root, baseline);
}

/** When the change was made: while an agent ran, or since the first reading of the run. */
type ChangeWindow = "agent" | "run";

type EarlyChange = {
  /** In the order `git-dir`, `global-config`, `local-config`, `info`. */
  fields: string[];
  /** Set when the shared config changed. */
  shared?: SharedConfigState;
  window: ChangeWindow;
};

// Roots where `agentGitPointerChanged` found a change in this process. Git is refused there, so the
// fields and the record are kept from the one reading that was made at the time.
const earlyChanges = new Map<string, EarlyChange>();
// Whether a global config change was found in this process. Git is refused everywhere after it, so
// the comparison is not repeated and every repository of the run reports the field.
let globalConfigChangeFound = false;

/** For tests: forget the changes that earlier cases found. */
export function clearSharedGitConfigChanges(): void {
  earlyChanges.clear();
  globalConfigChangeFound = false;
  runConfigBaselines.clear();
}

const CHANGED_SINCE_RUN_START = "changed after this run read it before its first agent";

/** The part of a refusal's reason that says when the change was made. */
function changeWindowText(window: ChangeWindow, fields: string): string {
  const when = window === "agent" ? "changed while the agent ran" : CHANGED_SINCE_RUN_START;
  return `${when} (agent-git-state-write, ${fields})`;
}

/**
 * Whether Git must not be run in `repoRoot` any more. All three are compared, also after one of
 * them differs, so that the block names everything a person has to restore:
 *
 * 1. `.git` of `repoRoot`, or the `commondir`, `gitdir` or `config.worktree` of the Git directory
 *    it names. Reads files only; Git is refused in `repoRoot`.
 * 2. The global config. It applies to Git in every repository: with `core.attributesFile` and a
 *    `filter.<name>.clean`, the `git status` and `git diff` that record a block would run a
 *    command. Git is refused in every directory.
 * 3. The config that every working tree shares. Git is refused in every working tree of the
 *    repository.
 *
 * The refusal holds for every later Git command of this process and of the processes it starts, so
 * recording the block cannot run a command the agent wrote. Call it first after an agent exits,
 * before any other check.
 */
export function agentGitPointerChanged(
  repoRoot: string,
  before: AgentGitStateSnapshot,
  window: ChangeWindow = "agent",
): boolean {
  const root = resolve(repoRoot);
  if (earlyChanges.has(root)) return true;

  const pointerChanged = gitPointerChanged(before.pointer, readGitPointer(repoRoot));
  // Git can be refused here already: another repository of the run changed the global config, or
  // another working tree of this repository the shared one. This one is compared all the same,
  // unless the snapshot itself was taken under a refusal and holds nothing to compare with.
  const refused = refusedGitReason(repoRoot) !== undefined && hasConfigEntries(before);
  const reader = (untrusted: boolean): GitReader =>
    untrusted || refused ? snapshotReader(repoRoot, before.pointer) : workingTreeReader(repoRoot);

  globalConfigChangeFound ||=
    before.globalConfig !== globalConfigDigest(repoRoot, reader(pointerChanged));
  const shared = sharedConfigChange(before, reader(pointerChanged || globalConfigChangeFound));

  const fields = [
    ...(pointerChanged ? [GIT_DIR_FIELD] : []),
    ...(globalConfigChangeFound ? [GLOBAL_CONFIG_FIELD] : []),
    ...(shared?.fields ?? []),
  ];
  if (fields.length === 0) return false;
  earlyChanges.set(root, { fields, ...(shared ? { shared: shared.after } : {}), window });

  if (pointerChanged) {
    refuseGitIn(
      repoRoot,
      `.git or the Git directory it names ${changeWindowText(window, GIT_DIR_FIELD)}. ` +
        gitPointerRepairHint(repoRoot),
    );
  }
  if (globalConfigChangeFound) {
    refuseGitEverywhere(
      `the global Git config ${changeWindowText(window, GLOBAL_CONFIG_FIELD)}. Inspect ` +
        "~/.gitconfig and $XDG_CONFIG_HOME/git/config (~/.config/git/config), or the file " +
        "GIT_CONFIG_GLOBAL names, and remove what you did not write before running git or " +
        "specdojo again.",
    );
  }
  if (shared) {
    const reason =
      "the Git config that every worktree shares " +
      `${changeWindowText(window, shared.fields.join(", "))}. Inspect and restore .git/config ` +
      "and .git/info/attributes of the repository before running git in any of its working trees.";
    if (!pointerChanged) refuseGitIn(repoRoot, reason);
    // The directory of the snapshot, not the one a changed `.git` names now.
    if (before.pointer.commonDir !== "") refuseGitInCommonDir(before.pointer.commonDir, reason);
  }
  return true;
}

/** Fields of the changes that `agentGitPointerChanged` found in `repoRoot`. */
function earlyChangeFields(repoRoot: string): string[] {
  const fields = earlyChanges.get(resolve(repoRoot))?.fields ?? [];
  if (!globalConfigChangeFound || fields.includes(GLOBAL_CONFIG_FIELD)) return fields;
  // Found through another repository after this one was compared.
  const index = fields.includes(GIT_DIR_FIELD) ? 1 : 0;
  return [...fields.slice(0, index), GLOBAL_CONFIG_FIELD, ...fields.slice(index)];
}

const ATTRIBUTES_FILE = "info/attributes";

function isDirectory(path: string): boolean {
  return statSync(path, { throwIfNoEntry: false })?.isDirectory() ?? false;
}

/**
 * The local config (beyond `INERT_CONFIG_KEY` and parallel work) or `info/attributes` when it
 * differs from the snapshot. Both are shared by every worktree and choose programs Git starts:
 * a `filter.<name>.clean` runs on `git status` and `git diff`, `gpg.program` on a `git log` that
 * shows signatures. The commands used here (`git config --list`, `git for-each-ref`,
 * `git rev-parse --git-path`) start none of them.
 */
function sharedConfigChange(
  before: AgentGitStateSnapshot,
  reader: GitReader,
): { fields: string[]; after: SharedConfigState } | undefined {
  // The agent removed the repository itself; `git-dir` reports that, and no config is left.
  if (before.pointer.commonDir !== "" && !isDirectory(before.pointer.commonDir)) return undefined;
  const after: SharedConfigState = {
    localConfig: localConfigSnapshot(reader),
    refs: refTips(reader),
    info: infoDigests(reader),
  };
  const fields: string[] = [];
  if (localConfigChanged(before, after) && !onlyInertConfigKeysChanged(before, after)) {
    fields.push("local-config");
  }
  const attributesChanged =
    before.info === null || after.info === null
      ? before.info !== after.info
      : before.info[ATTRIBUTES_FILE] !== after.info[ATTRIBUTES_FILE];
  if (attributesChanged) fields.push("info");
  return fields.length === 0 ? undefined : { fields, after };
}

export function changedAgentGitStateFields(
  repoRoot: string,
  before: AgentGitStateSnapshot,
): string[] {
  // The global config is compared there, before the Git commands of the snapshot below.
  if (agentGitPointerChanged(repoRoot, before)) return earlyChangeFields(repoRoot);
  const after = captureAgentGitStateSnapshot(repoRoot);
  const changed: string[] = [];
  if (before.head !== after.head) changed.push("HEAD");
  if (localConfigChanged(before, after)) changed.push("local-config");
  for (const [field, lines] of sharedStateFindings(repoRoot, before, after)) {
    if (lines.length > 0) changed.push(field);
  }
  return changed;
}

/** A repository of an agent run; `name` is undefined for the project repository (cwd). */
export type AgentGitStateRepo = { name?: string; root: string };

export type AgentRepoGitStateSnapshot = ReadonlyArray<{
  repo: AgentGitStateRepo;
  snapshot: AgentGitStateSnapshot;
}>;

export type AgentRepoGitStateChanges = {
  repo: AgentGitStateRepo;
  before: AgentGitStateSnapshot;
  fields: string[];
};

// PJR-98G4: プロダクト worktree も runner が commit を管理するため、同じ比較を全リポジトリで行う。
export function captureAgentGitStateAcrossRepos(
  repos: readonly AgentGitStateRepo[],
): AgentRepoGitStateSnapshot {
  const roots = repos.map((repo) => repo.root);
  return repos.map((repo) => ({ repo, snapshot: captureAgentGitStateSnapshot(repo.root, roots) }));
}

/**
 * Repositories whose `.git` pointer or shared Git config changed, or every repository when the
 * global config changed. Call it first after an agent exits, before any other check: the other
 * checks run Git, and Git reads what the agent wrote.
 */
export function changedAgentGitPointerAcrossRepos(
  before: AgentRepoGitStateSnapshot,
): AgentRepoGitStateChanges[] {
  return before
    .filter(({ repo, snapshot }) => agentGitPointerChanged(repo.root, snapshot))
    .map(({ repo, snapshot }) => ({
      repo,
      before: snapshot,
      fields: earlyChangeFields(repo.root),
    }));
}

/** Thrown when the Git config differs from what the run read before its first agent. */
export class GitConfigChangedError extends Error {
  readonly changes: readonly AgentRepoGitStateChanges[];

  constructor(message: string, changes: readonly AgentRepoGitStateChanges[]) {
    super(message);
    this.name = "GitConfigChangedError";
    this.changes = changes;
  }
}

/** The project worktree of a task and its product worktrees, as the repositories to compare. */
type TaskWorktrees = { path: string; repos?: ReadonlyArray<{ name: string; path: string }> };

function taskRepos(worktree: TaskWorktrees): AgentGitStateRepo[] {
  return [
    { root: worktree.path },
    ...(worktree.repos ?? []).map((product) => ({ name: product.name, root: product.path })),
  ];
}

/**
 * What the comparison before a commit or an integration found in `repos`, in the form the record
 * of a block takes. Empty when it found nothing there (a change found after an agent is not it).
 */
export function gitConfigChangesSinceRunStart(
  repos: readonly AgentGitStateRepo[],
): AgentRepoGitStateChanges[] {
  return repos.flatMap((repo) => {
    const root = resolve(repo.root);
    const before = runConfigBaselines.get(root);
    if (before === undefined || earlyChanges.get(root)?.window !== "run") return [];
    return [{ repo, before, fields: earlyChangeFields(root) }];
  });
}

/** The same for the worktrees of a task. */
export function taskGitConfigChangesSinceRunStart(
  worktree: TaskWorktrees,
): AgentRepoGitStateChanges[] {
  return gitConfigChangesSinceRunStart(taskRepos(worktree));
}

/**
 * Stop before `step` (a commit or an integration) when `.git`, the global config or the shared
 * config of a working tree in `repos` differs from the first reading this process made there (see
 * `runConfigBaselines`). The comparison is the one made first after an agent exits, so the same
 * differences count and the same ones do not (parallel work, the reconnect of VS Code, `user.name`,
 * `user.email` and the upstream of a branch). Git is refused as it is there, which also keeps the
 * record of the stop from running a command of the changed config.
 *
 * A working tree without a reading (a resumed run that starts no agent) is read now, and compared
 * from the next call on.
 */
export function assertGitConfigUnchangedSinceRunStart(
  repos: readonly AgentGitStateRepo[],
  step: "commit" | "integration",
): void {
  const known = new Set(earlyChanges.keys());
  for (const { root } of repos) {
    const baseline = runConfigBaselines.get(resolve(root));
    if (baseline !== undefined) agentGitPointerChanged(root, baseline, "run");
    // Reading it remembers it.
    else if (isDirectory(root)) captureAgentGitStateSnapshot(root);
  }
  const changes = gitConfigChangesSinceRunStart(repos);
  if (changes.length === 0) return;
  const message =
    `agent-git-state-write: Git config ${CHANGED_SINCE_RUN_START}; ` +
    `fields=${qualifiedGitStateFields(changes).join(", ")}; found before the ${step}, which was ` +
    "not made, and git is not run any more. If you made the change yourself, resume the run: the " +
    "process that resumes it compares with the config as it is then. Otherwise remove what you " +
    "did not write before running git or specdojo again";
  // Once per finding: the later steps of the same run meet the same change.
  if (changes.some((change) => !known.has(resolve(change.repo.root)))) {
    process.stderr.write(`blocked: ${message}\n`);
  }
  throw new GitConfigChangedError(message, changes);
}

/** The same for the worktrees of a task. */
export function assertTaskGitConfigUnchanged(
  worktree: TaskWorktrees,
  step: "commit" | "integration",
): void {
  assertGitConfigUnchangedSinceRunStart(taskRepos(worktree), step);
}

/** Changed Git state fields per repository; unchanged repositories are omitted. */
export function changedAgentGitStateAcrossRepos(
  before: AgentRepoGitStateSnapshot,
): AgentRepoGitStateChanges[] {
  return before
    .map(({ repo, snapshot }) => ({
      repo,
      before: snapshot,
      fields: changedAgentGitStateFields(repo.root, snapshot),
    }))
    .filter((change) => change.fields.length > 0);
}

/** Fields qualified with the product repository name (`<name>:HEAD`); project fields stay bare. */
export function qualifiedGitStateFields(changes: readonly AgentRepoGitStateChanges[]): string[] {
  return changes.flatMap((change) =>
    change.fields.map((field) => (change.repo.name ? `${change.repo.name}:${field}` : field)),
  );
}

function commandStdout(snapshot: string): string {
  try {
    const parsed: unknown = JSON.parse(snapshot);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const stdout = (parsed as { stdout?: unknown }).stdout;
      if (typeof stdout === "string") return stdout.trim();
    }
  } catch {
    // 解析できないスナップショットは「値なし」として扱い、申し送りの記録自体は続ける。
  }
  return "";
}

function describeHead(snapshot: string): string {
  const [revParse = "", symbolicRef = ""] = snapshot.split("\n");
  const commit = commandStdout(revParse) || "(none)";
  const ref = commandStdout(symbolicRef) || "(detached)";
  return `${ref} @ ${commit}`;
}

function localConfigEntries(snapshot: string): string[] {
  try {
    const parsed: unknown = JSON.parse(snapshot);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const entries = (parsed as { entries?: unknown }).entries;
      if (Array.isArray(entries)) {
        return entries.filter((entry): entry is string => typeof entry === "string");
      }
    }
  } catch {
    // 同上。キー差分を出せない場合は、フィールド名だけの記録に留める。
  }
  return [];
}

function describeKeyDifference(before: readonly string[], after: readonly string[]): string[] {
  const removed = [...before];
  const added: string[] = [];
  for (const key of after) {
    const index = removed.indexOf(key);
    if (index === -1) added.push(key);
    else removed.splice(index, 1);
  }
  const lines: string[] = [];
  if (added.length > 0) lines.push(`+ ${[...new Set(added)].sort().join(", ")}`);
  if (removed.length > 0) lines.push(`- ${[...new Set(removed)].sort().join(", ")}`);
  return lines;
}

function localConfigSection(
  before: ConfigSnapshot,
  after: ConfigSnapshot,
  t: ReturnType<typeof execTranslator>,
): string {
  const [guardedBefore, guardedAfter] = guardedConfigEntries(before, after);
  const difference = describeKeyDifference(
    guardedBefore.map(configKey),
    guardedAfter.map(configKey),
  );
  return [
    t("protection.localConfig"),
    ...(difference.length > 0
      ? difference.map((line) => `  ${line}`)
      : [`  ${t("protection.localConfigValues")}`]),
  ].join("\n");
}

// block した Git 状態変更を、人が判断できる形へ要約する。local config は値に資格情報を
// 含みうるためキー名だけを出力し、値は適用者が repository 側で確認する前提にする。
export function describeAgentGitStateChanges(
  repoRoot: string,
  before: AgentGitStateSnapshot,
  fields: readonly string[],
  locale?: OutputLocale,
): string {
  const t = execTranslator(locale);
  // これらの変化の後は、その置き場（global ならどのリポジトリでも）で git を流さない。止める前に
  // 1 度だけ読んだ前後と、ファイルから読んだ `.git` を、見つけた欄のすべてについて記録する。
  const early = earlyChanges.get(resolve(repoRoot));
  if (early || fields.includes(GIT_DIR_FIELD) || fields.includes(GLOBAL_CONFIG_FIELD)) {
    const sections: string[] = [];
    if (fields.includes(GIT_DIR_FIELD)) {
      sections.push(
        t("protection.gitDir"),
        describeGitPointerChange(before.pointer, readGitPointer(repoRoot)),
        gitPointerRepairHint(repoRoot),
      );
    }
    // 値は出さず、変化した事実だけを記録する。
    if (fields.includes(GLOBAL_CONFIG_FIELD)) sections.push(t("protection.globalConfig"));
    if (early?.shared) {
      sections.push(t("protection.sharedConfig"));
      if (fields.includes("local-config")) {
        sections.push(localConfigSection(before, early.shared, t));
      }
      if (fields.includes("info")) {
        const lines = namedValueFindings(before.info, early.shared.info, "info could not be read");
        sections.push([t("protection.info"), ...lines.map((line) => `  ${line}`)].join("\n"));
      }
    }
    return sections.join("\n");
  }
  const after = captureAgentGitStateSnapshot(repoRoot);
  const sections: string[] = [];
  if (fields.includes("HEAD")) {
    sections.push(
      [
        "HEAD:",
        `  before: ${describeHead(before.head)}`,
        `  after:  ${describeHead(after.head)}`,
      ].join("\n"),
    );
  }
  if (fields.includes("local-config")) sections.push(localConfigSection(before, after, t));
  // hook・info・index はファイル名だけを出力し、global の設定は変化した事実だけを出力する。
  const labels: Record<string, string> = {
    hooks: t("protection.hooks"),
    info: t("protection.info"),
    index: t("protection.index"),
  };
  for (const [field, lines] of sharedStateFindings(repoRoot, before, after)) {
    if (!fields.includes(field)) continue;
    const label = labels[field] ?? `${field}:`;
    sections.push([label, ...lines.map((line) => `  ${line}`)].join("\n"));
  }
  return sections.join("\n");
}

export function agentGitStateViolation(fields: readonly string[]): string {
  return (
    "agent-git-state-write: Git state changes detected; " +
    `fields=${fields.join(", ")}; ` +
    "agent must leave commits and repository configuration changes to the parent runner"
  );
}
