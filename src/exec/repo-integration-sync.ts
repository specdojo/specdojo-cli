import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { execOutputLocale, execTranslator } from "./messages/index.js";
import { productIntegrationTarget } from "./task-repos.js";
import {
  resolveTranslationSourceConflicts,
  translationSourceCommitNote,
  type TranslationSourceAttempt,
  type TranslationSourceResolution,
} from "./translation-source-conflict.js";
import { abortMerge } from "./worktree-ops.js";
import { gitOutput, gitResult, type ExecWorktree } from "./worktree.js";
import {
  PROJECT_REPO_NAME,
  branchExists,
  dirtyPaths,
  gitText,
  mergeInProgress,
  zeroSeparated,
} from "./repo-integration-git.js";

export type IntegrationTargetSyncStatus = "merged" | "up-to-date" | "skipped";

// Combines both sides of a conflicted file: the exec branch content and the integration target
// content. Throwing aborts the sync and leaves the exec branch unchanged.
export type IntegrationConflictResolver = (execContent: string, targetContent: string) => string;

// Combines an uncommitted worktree file with the merged HEAD. `base` is the file at the original
// HEAD and `head` at the merged HEAD (undefined when absent). Throwing aborts the sync and restores
// the original worktree.
export type UncommittedChangeResolver = (contents: {
  base: string | undefined;
  head: string | undefined;
  worktree: string;
}) => string;

export type IntegrationTargetSync = {
  repo: string;
  target: string;
  status: IntegrationTargetSyncStatus;
  detail?: string;
  // PJR-J834: 翻訳元の版だけの衝突を、合わさった原文から計算し直して解いた訳のファイル。
  translationSources?: string[];
};

function isAncestor(cwd: string, ancestor: string, descendant: string): boolean {
  return gitResult(cwd, ["merge-base", "--is-ancestor", ancestor, descendant]).status === 0;
}

function hasPathAt(cwd: string, ref: string, path: string): boolean {
  return gitResult(cwd, ["cat-file", "-e", `${ref}:${path}`]).status === 0;
}

function gitFailure(result: ReturnType<typeof gitResult>): string {
  return [gitText(result.stdout), gitText(result.stderr)]
    .join("\n")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join(" ");
}

type StashedWorktree = {
  oid: string;
  untrackedPaths: string[];
};

// stash は全 worktree で共有される。利用者や並行の run が間に積んだ stash を自分のものと取り違えない
// よう、message に一意の印を入れ、先頭ではなく印で探す（PJR-93PN）。
function findStashByMessage(cwd: string, message: string): string | undefined {
  for (const line of gitOutput(cwd, ["stash", "list", "--format=%H %gs"]).split("\n")) {
    if (line.endsWith(`: ${message}`)) return line.slice(0, line.indexOf(" "));
  }
  return undefined;
}

function stashWorktreeChanges(cwd: string, repo: string): StashedWorktree | undefined {
  const dirty = dirtyPaths(cwd);
  if (dirty.size === 0) return undefined;
  const message = `specdojo: ${repo} integration-target sync ${randomUUID()}`;
  const untrackedPaths = zeroSeparated(cwd, ["ls-files", "--others", "--exclude-standard", "-z"]);
  const stash = gitResult(cwd, ["stash", "push", "--include-untracked", "--message", message]);
  if (stash.status !== 0) {
    const detail = gitFailure(stash) || `exit ${stash.status ?? "unknown"}`;
    throw new Error(`${repo}: cannot preserve uncommitted changes before sync: ${detail}`);
  }
  const oid = findStashByMessage(cwd, message);
  if (!oid) {
    // `git stash push` は、submodule の中だけが変わっているときなどに、何も保存せず成功を返す。
    throw new Error(
      execTranslator(execOutputLocale())("sync.stashNotCreated", {
        repo,
        files: [...dirty].sort().join(", "),
      }),
    );
  }
  return { oid, untrackedPaths };
}

const DROP_STASH_ATTEMPTS = 5;

// `git stash drop` は番号でしか消せず、番号を調べてから消すまでに別の stash が積まれるとずれる。
// 消えた stash を git の出力で確かめ、他人のものなら元の message で戻してからやり直す。
function dropStash(cwd: string, stashOid: string): void {
  for (let attempt = 0; attempt < DROP_STASH_ATTEMPTS; attempt += 1) {
    const entries = gitOutput(cwd, ["stash", "list", "--format=%H"]).split("\n");
    const index = entries.indexOf(stashOid);
    if (index < 0) return;
    const output = gitOutput(cwd, ["stash", "drop", `stash@{${index}}`]);
    const dropped = /\(([0-9a-f]{40,64})\)\s*$/u.exec(output)?.[1];
    if (!dropped || dropped === stashOid) return;
    const message = gitOutput(cwd, ["log", "-1", "--format=%s", dropped]).trim();
    gitOutput(cwd, ["stash", "store", "--message", message, dropped]);
  }
  process.stderr.write(
    `${execTranslator(execOutputLocale())("sync.stashNotDropped", { stash: stashOid })}\n`,
  );
}

function applyStashedWorktree(cwd: string, stashOid: string): ReturnType<typeof gitResult> {
  // `--index` は merge commit 側の index と衝突し、同一ファイルの非競合 hunk も戻せないため使わない。
  return gitResult(cwd, ["stash", "apply", "--quiet", stashOid]);
}

function treeObjectAt(cwd: string, ref: string, path: string): string | undefined {
  const entry = gitResult(cwd, ["ls-tree", "-z", ref, "--", path]);
  if (entry.status !== 0) return undefined;
  const output = gitText(entry.stdout);
  const separator = output.indexOf("\t");
  if (separator < 0) return undefined;
  return output.slice(0, separator).split(" ").at(-1);
}

function classifyTrackedStashedUntrackedPaths(
  cwd: string,
  stash: StashedWorktree,
): { identical: string[]; conflicting: string[] } {
  const identical: string[] = [];
  const conflicting: string[] = [];
  const untrackedRef = `${stash.oid}^3`;
  for (const path of stash.untrackedPaths) {
    const mergedObject = treeObjectAt(cwd, "HEAD", path);
    if (!mergedObject) continue;
    const stashedObject = treeObjectAt(cwd, untrackedRef, path);
    (stashedObject === mergedObject ? identical : conflicting).push(path);
  }
  return { identical, conflicting };
}

// PJR-XQHG: an uncommitted worktree file kept out of the stash and the merge. `content` is
// undefined when the worktree deleted the file.
type SetAsidePath = { path: string; content: Buffer | undefined };

function isUnderAnyPath(path: string, prefixes: readonly string[]): boolean {
  return prefixes.some((prefix) => {
    const normalized = prefix.replace(/\/+$/u, "");
    return path === normalized || path.startsWith(`${normalized}/`);
  });
}

function writeSetAsidePath(cwd: string, path: string, content: Buffer | string | undefined): void {
  const file = resolve(cwd, path);
  if (content === undefined) {
    rmSync(file, { force: true });
    return;
  }
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}

// Save the worktree content of `paths` and return them to HEAD so that neither the stash nor the
// merge sees them. The caller writes them back after the merge.
function setAsideWorktreePaths(cwd: string, paths: readonly string[]): SetAsidePath[] {
  const entries = paths.map((path) => {
    const file = resolve(cwd, path);
    return { path, content: existsSync(file) ? readFileSync(file) : undefined };
  });
  const tracked = paths.filter((path) => hasPathAt(cwd, "HEAD", path));
  if (tracked.length > 0) {
    gitOutput(cwd, ["restore", "--source=HEAD", "--staged", "--worktree", "--", ...tracked]);
  }
  for (const path of paths.filter((candidate) => !tracked.includes(candidate))) {
    gitResult(cwd, ["rm", "--cached", "--quiet", "--ignore-unmatch", "--", path]);
    rmSync(resolve(cwd, path), { force: true });
  }
  return entries;
}

function fileAt(cwd: string, ref: string, path: string): string | undefined {
  return hasPathAt(cwd, ref, path) ? gitOutput(cwd, ["show", `${ref}:${path}`]) : undefined;
}

function restoreOriginalWorktree(params: {
  cwd: string;
  repo: string;
  originalHead: string;
  stash: StashedWorktree | undefined;
  setAside: readonly SetAsidePath[];
  reason: string;
}): never {
  const preserved = params.stash
    ? `; executor changes remain preserved in stash ${params.stash.oid}`
    : "";
  const reset = gitResult(params.cwd, ["reset", "--hard", params.originalHead]);
  if (reset.status === 0 && params.stash && params.stash.untrackedPaths.length > 0) {
    gitResult(params.cwd, ["clean", "-d", "-f", "--", ...params.stash.untrackedPaths]);
  }
  if (reset.status !== 0) {
    const detail = gitFailure(reset) || `exit ${reset.status ?? "unknown"}`;
    throw new Error(
      `${params.repo}: ${params.reason}; failed to restore the original HEAD: ${detail}${preserved}`,
    );
  }
  if (params.stash) {
    const restored = applyStashedWorktree(params.cwd, params.stash.oid);
    if (restored.status !== 0) {
      const detail = gitFailure(restored) || `exit ${restored.status ?? "unknown"}`;
      throw new Error(
        `${params.repo}: ${params.reason}; failed to restore executor changes: ${detail}${preserved}`,
      );
    }
    dropStash(params.cwd, params.stash.oid);
  }
  for (const entry of params.setAside) writeSetAsidePath(params.cwd, entry.path, entry.content);
  throw new Error(`${params.repo}: ${params.reason}`);
}

// `git stash apply --quiet` prints nothing on a conflict; name the conflicted files instead.
function stashApplyFailure(cwd: string, result: ReturnType<typeof gitResult>): string {
  const conflicted = zeroSeparated(cwd, ["diff", "--name-only", "--diff-filter=U", "-z"]);
  const output = gitFailure(result);
  if (conflicted.length > 0) {
    return `conflicting files: ${conflicted.join(", ")}` + (output ? ` (${output})` : "");
  }
  return output || `exit ${result.status ?? "unknown"}`;
}

/**
 * Merge `target` into the branch checked out at `cwd` (an exec worktree) with a merge commit.
 * Uncommitted changes (including untracked files) are stashed before the merge and restored
 * without restoring the old index. Conflicts on `theirsPaths` (repository-relative) take the
 * target side and conflicts on `oursPaths` keep the exec branch side. Conflicts on `resolvedPaths`
 * write the resolver's combination of both sides (when either side deleted the file, the target
 * side is taken). PJR-J834: when every remaining conflict is on a translation source version only
 * (`source_hash` in a translation's frontmatter or in `docs/<locale>/translated-from.yaml`), the
 * version is recomputed from the merged source and the files are returned in `translationSources`.
 * Any other committed conflict aborts the merge. If restoring the stash conflicts,
 * the merge commit is rolled back and the executor changes are restored on the original HEAD.
 *
 * PJR-XQHG: uncommitted changes under `runnerOwnedPaths` (the runner's records of the run, as
 * repository-relative files or directories) stay out of the stash and the merge and are written
 * back unchanged after it; their committed conflicts take the target side. Uncommitted changes on
 * `uncommittedResolvers` paths stay out the same way and are written back as the resolver's
 * combination with the merged HEAD.
 */
export function syncWorktreeWithIntegrationTarget(params: {
  repo: string;
  cwd: string;
  target: string;
  message: string;
  theirsPaths?: readonly string[];
  oursPaths?: readonly string[];
  resolvedPaths?: ReadonlyMap<string, IntegrationConflictResolver>;
  runnerOwnedPaths?: readonly string[];
  uncommittedResolvers?: ReadonlyMap<string, UncommittedChangeResolver>;
  // PJR-F8KT: exec branch に統合先に無い commit が無いときは、merge commit を作らず fast-forward
  // する。merge commit を作ると、その branch を統合先へ戻す統合段が tree の変わらない merge commit
  // を統合先に入れてしまう（プロダクトを変えない run の再開）。
  fastForwardWhenBehind?: boolean;
  // false にすると、翻訳元の版だけの衝突も解かずに止まる（既定は解く）。
  resolveTranslationSources?: boolean;
}): IntegrationTargetSync {
  const { repo, cwd, target, message } = params;
  if (isAncestor(cwd, target, "HEAD")) return { repo, target, status: "up-to-date" };
  const fastForward = params.fastForwardWhenBehind === true && isAncestor(cwd, "HEAD", target);

  const originalHead = gitOutput(cwd, ["rev-parse", "HEAD"]).trim();
  const runnerOwned = params.runnerOwnedPaths ?? [];
  const uncommittedResolvers =
    params.uncommittedResolvers ?? new Map<string, UncommittedChangeResolver>();
  const setAside = setAsideWorktreePaths(
    cwd,
    [...dirtyPaths(cwd)]
      .filter((path) => isUnderAnyPath(path, runnerOwned) || uncommittedResolvers.has(path))
      .sort(),
  );
  let translationSources: TranslationSourceResolution[] = [];
  let stash: StashedWorktree | undefined;
  try {
    stash = stashWorktreeChanges(cwd, repo);
  } catch (error) {
    for (const entry of setAside) writeSetAsidePath(cwd, entry.path, entry.content);
    throw error;
  }
  const hasPreserved = stash !== undefined || setAside.length > 0;
  function restore(reason: string): never {
    return restoreOriginalWorktree({ cwd, repo, originalHead, stash, setAside, reason });
  }

  if (fastForward) {
    const advanced = gitResult(cwd, ["merge", "--ff-only", "--no-verify", target]);
    if (advanced.status !== 0) {
      if (mergeInProgress(cwd)) abortMerge(cwd);
      const output = gitFailure(advanced);
      const reason =
        `cannot fast-forward the exec branch to ${target}` + (output ? `: ${output}` : "");
      if (hasPreserved) restore(reason);
      throw new Error(`${repo}: ${reason}`);
    }
  } else {
    commitMergeWithTarget();
  }

  function commitMergeWithTarget(): void {
    const merge = gitResult(cwd, [
      "merge",
      "--no-commit",
      "--no-ff",
      "--no-verify",
      "-m",
      message,
      target,
    ]);
    if (merge.status !== 0 && !mergeInProgress(cwd)) {
      const output = gitFailure(merge);
      const reason = `cannot merge ${target} into the exec branch` + (output ? `: ${output}` : "");
      if (hasPreserved) restore(reason);
      throw new Error(`${repo}: ${reason}`);
    }
    try {
      resolveConflictsAndCommit();
    } catch (error) {
      if (mergeInProgress(cwd)) abortMerge(cwd);
      if (hasPreserved) {
        restore(error instanceof Error ? error.message.replace(`${repo}: `, "") : String(error));
      }
      throw error;
    }
  }

  function resolveConflictsAndCommit(): void {
    const conflicted = zeroSeparated(cwd, ["diff", "--name-only", "--diff-filter=U", "-z"]);
    const theirs = new Set([
      ...(params.theirsPaths ?? []),
      ...conflicted.filter((path) => isUnderAnyPath(path, runnerOwned)),
    ]);
    const ours = new Set(params.oursPaths ?? []);
    const resolvers = params.resolvedPaths ?? new Map<string, IntegrationConflictResolver>();
    const unexpected = conflicted.filter(
      (path) => !theirs.has(path) && !ours.has(path) && !resolvers.has(path),
    );
    if (unexpected.length > 0) {
      const attempt: TranslationSourceAttempt =
        params.resolveTranslationSources === false
          ? { kind: "unresolved", reasons: [] }
          : resolveTranslationSourceConflicts({
              cwd,
              theirs: target,
              paths: unexpected,
              conflicted,
            });
      if (attempt.kind === "unresolved") {
        throw new Error(
          `${repo}: merge conflicts with ${target}: ${unexpected.join(", ")}` +
            (attempt.reasons.length > 0
              ? `; translation source versions were not recomputed: ${attempt.reasons.join("; ")}`
              : ""),
        );
      }
      translationSources = attempt.files;
      for (const file of translationSources) {
        writeFileSync(resolve(cwd, file.path), file.content, "utf8");
        gitOutput(cwd, ["add", "--", file.path]);
      }
    }
    const recomputed = new Set(translationSources.map((file) => file.path));
    for (const path of conflicted) {
      if (recomputed.has(path)) continue;
      const resolver = resolvers.get(path);
      if (resolver && hasPathAt(cwd, "HEAD", path) && hasPathAt(cwd, target, path)) {
        const execContent = gitOutput(cwd, ["show", `HEAD:${path}`]);
        const targetContent = gitOutput(cwd, ["show", `${target}:${path}`]);
        writeFileSync(resolve(cwd, path), resolver(execContent, targetContent), "utf8");
        gitOutput(cwd, ["add", "--", path]);
        continue;
      }
      const side = theirs.has(path) || resolver ? target : "HEAD";
      if (hasPathAt(cwd, side, path)) {
        gitOutput(cwd, ["checkout", side, "--", path]);
        gitOutput(cwd, ["add", "--", path]);
      } else {
        gitOutput(cwd, ["rm", "--quiet", "--force", "--", path]);
      }
    }
    const unresolved = zeroSeparated(cwd, ["diff", "--name-only", "--diff-filter=U", "-z"]);
    if (unresolved.length > 0) {
      throw new Error(`${repo}: unresolved conflicts with ${target}: ${unresolved.join(", ")}`);
    }
    // The merge is runner-internal; hooks would re-run the very checks the resume is about to run.
    gitOutput(cwd, [
      "commit",
      "--no-verify",
      "-m",
      message,
      ...(translationSources.length > 0
        ? ["-m", translationSourceCommitNote(translationSources.map((file) => file.path))]
        : []),
    ]);
  }

  if (stash) {
    const trackedUntracked = classifyTrackedStashedUntrackedPaths(cwd, stash);
    if (trackedUntracked.conflicting.length > 0) {
      restore(
        `uncommitted executor changes conflict with ${target}: ` +
          `untracked files differ from tracked integration files: ${trackedUntracked.conflicting.join(", ")}`,
      );
    }
    if (trackedUntracked.identical.length > 0) {
      const removed = gitResult(cwd, [
        "rm",
        "--quiet",
        "--force",
        "--",
        ...trackedUntracked.identical,
      ]);
      if (removed.status !== 0) {
        const detail = gitFailure(removed) || `exit ${removed.status ?? "unknown"}`;
        restore(`cannot prepare identical untracked files for restore: ${detail}`);
      }
    }
    const restored = applyStashedWorktree(cwd, stash.oid);
    if (restored.status !== 0) {
      restore(
        `uncommitted executor changes conflict with ${target}: ${stashApplyFailure(cwd, restored)}`,
      );
    }
    if (trackedUntracked.identical.length > 0) {
      const resolved = gitResult(cwd, ["checkout", "HEAD", "--", ...trackedUntracked.identical]);
      if (resolved.status !== 0) {
        const detail = gitFailure(resolved) || `exit ${resolved.status ?? "unknown"}`;
        restore(`cannot finish restoring identical untracked files: ${detail}`);
      }
    }
  }
  for (const entry of setAside) {
    const resolver = uncommittedResolvers.get(entry.path);
    if (!resolver || entry.content === undefined) {
      writeSetAsidePath(cwd, entry.path, entry.content);
      continue;
    }
    let combined: string;
    try {
      combined = resolver({
        base: fileAt(cwd, originalHead, entry.path),
        head: fileAt(cwd, "HEAD", entry.path),
        worktree: entry.content.toString("utf8"),
      });
    } catch (error) {
      restore(error instanceof Error ? error.message : String(error));
    }
    writeSetAsidePath(cwd, entry.path, combined);
  }
  if (stash) dropStash(cwd, stash.oid);
  if (translationSources.length === 0) return { repo, target, status: "merged" };
  const recomputedPaths = translationSources.map((file) => file.path);
  return {
    repo,
    target,
    status: "merged",
    detail: `recomputed translation source versions: ${recomputedPaths.join(", ")}`,
    translationSources: recomputedPaths,
  };
}

/**
 * Bring every repository of a task up to date with its integration target before a resumed stage
 * re-runs parent validations: products in declaration order, then the project. A product whose
 * integration target is not a local branch is skipped (the integration preflight reports it).
 * Products named in `integratedProducts` are skipped too: merging into an already integrated exec
 * branch would make the integration stage merge it again. A product exec branch without commits of
 * its own is fast-forwarded instead of merged, so the integration stage sees it as unchanged.
 * Throws on the first repository that cannot be synced; earlier repositories keep their merge.
 */
export function syncTaskWorktreesWithIntegrationTargets(params: {
  worktree: ExecWorktree;
  projectTarget: string;
  message: string;
  // project worktree からの相対パス。項目自身の記帳ファイルで、競合時は統合先の内容を採る。
  projectTheirsPaths?: readonly string[];
  // project worktree からの相対パス。exec branch 側を最新とする記録で、競合時は exec branch の内容を採る。
  projectOursPaths?: readonly string[];
  // project worktree からの相対パス。競合時は exec branch と統合先の内容を resolver で組み合わせる。
  projectResolvedPaths?: ReadonlyMap<string, IntegrationConflictResolver>;
  // project worktree からの相対パス（ファイルまたはディレクトリ）。runner の実行の記録で、未 commit の
  // 内容を取り込みの外へ避け、取り込みの後にそのまま戻す（PJR-XQHG）。
  projectRunnerOwnedPaths?: readonly string[];
  // project worktree からの相対パス。未 commit の内容を取り込みの外へ避け、取り込み後の HEAD と
  // resolver で組み合わせて戻す（PJR-XQHG）。
  projectUncommittedResolvers?: ReadonlyMap<string, UncommittedChangeResolver>;
  // PJR-6RN3: 前回の統合段で統合済み（merged / unchanged）と記録されたプロダクト名。
  integratedProducts?: ReadonlySet<string>;
}): IntegrationTargetSync[] {
  const synced: IntegrationTargetSync[] = [];
  for (const product of params.worktree.repos ?? []) {
    const target = productIntegrationTarget(product);
    if (product.integrationStrategy === "branch-only" || product.integrationStrategy === "ff") {
      synced.push({
        repo: product.name,
        target,
        status: "skipped",
        detail:
          product.integrationStrategy === "ff"
            ? "fast-forward only (ff)"
            : "product-side review (branch-only)",
      });
      continue;
    }
    if (params.integratedProducts?.has(product.name)) {
      synced.push({ repo: product.name, target, status: "skipped", detail: "already integrated" });
      continue;
    }
    if (!existsSync(product.path)) {
      synced.push({ repo: product.name, target, status: "skipped", detail: "worktree missing" });
      continue;
    }
    if (target === "HEAD" || target === product.branch || !branchExists(product.repoRoot, target)) {
      synced.push({
        repo: product.name,
        target,
        status: "skipped",
        detail: "integration branch is not a local branch",
      });
      continue;
    }
    synced.push(
      syncWorktreeWithIntegrationTarget({
        repo: product.name,
        cwd: product.path,
        target,
        message: params.message,
        fastForwardWhenBehind: true,
      }),
    );
  }
  synced.push(
    syncWorktreeWithIntegrationTarget({
      repo: PROJECT_REPO_NAME,
      cwd: params.worktree.path,
      target: params.projectTarget,
      message: params.message,
      theirsPaths: params.projectTheirsPaths,
      oursPaths: params.projectOursPaths,
      resolvedPaths: params.projectResolvedPaths,
      runnerOwnedPaths: params.projectRunnerOwnedPaths,
      uncommittedResolvers: params.projectUncommittedResolvers,
    }),
  );
  return synced;
}
