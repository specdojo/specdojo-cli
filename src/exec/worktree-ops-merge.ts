import { runWorktreeProcess, timeWorktreeOperation } from "./worktree-process.js";
import { gitResultAsync } from "../shared/git.js";
import { existsSync, lstatSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import {
  acquireSchedulerLockAsync,
  integrationLockTiming,
  releaseSchedulerLock,
  type SchedulerLock,
} from "./events.js";
import {
  rebuildRegisterTicketFromEvents,
  unionRegisterEventLogs,
} from "../register/event-merge.js";
import { hasRegisterEventTrailer } from "../register/commit-message.js";
import { refsLineTaskId } from "../shared/commit-refs.js";
import { displayIdFromRegisterEventFilename, REGISTER_EVENTS_DIRNAME } from "../register/events.js";
import { displayIdFromTicketFilename } from "../register/item.js";
import { assertGitConfigUnchangedSinceRunStart } from "./agent-git-state.js";
import { isGradeCheckpointPath } from "./grade-checkpoint.js";
import { createIntegrationCommit } from "./integration-commit.js";
import { assertNoLeftoverStagedChanges, suspendStagedChanges } from "./merge-staged-changes.js";
import { runsPreMergeCommitHook } from "./pre-merge-commit-hook.js";
import {
  appendGitFailureLog,
  gitOutput,
  gitResult,
  summarizeGitHookFailure,
  worktreeNameFromTaskId,
  type ExecWorktree,
} from "./worktree.js";
import {
  assertCommitScope,
  commitTargetPaths,
  currentBranch,
  repoRelative,
  rootDirtyPaths,
  zeroSeparatedPaths,
  type WorktreeOpsContext,
} from "./worktree-ops-commit.js";

// A successful `git merge` runs post-merge, but a merge completed by the bookkeeping-conflict
// resolver below uses `git commit --no-verify` and therefore skips that hook. Invoke the same
// repository-local entry point explicitly after either path. Only a SpecDojo development checkout
// whose local bin points at dist is eligible; repositories consuming SpecDojo from node_modules
// remain unaffected. The script and this launcher are both best-effort so a dist rebuild failure
// never turns a completed merge into an integration failure.
function usesLocalSpecdojoDistBin(repoRoot: string): boolean {
  try {
    const packageJson = JSON.parse(readFileSync(resolve(repoRoot, "package.json"), "utf8")) as {
      name?: unknown;
      bin?: unknown;
    };
    if (packageJson.name !== "specdojo" || typeof packageJson.bin !== "object") return false;
    return (packageJson.bin as { specdojo?: unknown } | null)?.specdojo === "dist/specdojo.js";
  } catch {
    return false;
  }
}

async function runBuildIfStaleAfterMerge(repoRoot: string): Promise<void> {
  try {
    const scriptPath = resolve(repoRoot, "tools", "build-if-stale.mjs");
    if (!existsSync(scriptPath) || !usesLocalSpecdojoDistBin(repoRoot)) return;
    const result = await runWorktreeProcess(
      process.execPath,
      [scriptPath],
      {
        cwd: repoRoot,
        stdio: "inherit",
        shell: false,
      },
      "build-if-stale",
    );
    if (result.error) {
      process.stderr.write(
        `  [integrate] warning: build-if-stale could not start: ${result.error.message}\n`,
      );
    } else if (result.status !== 0) {
      process.stderr.write(
        `  [integrate] warning: build-if-stale failed with exit code ${result.status ?? "unknown"}\n`,
      );
    }
  } catch (error) {
    process.stderr.write(
      `  [integrate] warning: build-if-stale failed: ${error instanceof Error ? error.message : String(error)}\n`,
    );
  }
}

// A root working copy of an execution bookkeeping file (plan / result / claim or register event)
// captured before the merge releases it. `content` is null when the path did not exist.
type RootWorkingCopy = { rel: string; content: Buffer | null };

// The checkpoint commit lives on the exec branch only, so the root keeps its own uncommitted copy
// of the bookkeeping files while the task runs (the schedule/register state must stay visible at
// root). Before the exec branch is merged those copies must yield to the committed versions,
// otherwise the overlap guard below rejects the merge. Capture them so a failed merge can put the
// root back exactly as it was.
export function releaseRootWorkingCopies(repoRoot: string, relPaths: string[]): RootWorkingCopy[] {
  const snapshot: RootWorkingCopy[] = [];
  try {
    for (const rel of new Set(relPaths)) {
      const absolute = resolve(repoRoot, rel);
      const exists = lstatSync(absolute, { throwIfNoEntry: false }) !== undefined;
      snapshot.push({ rel, content: exists ? readFileSync(absolute) : null });
      restoreToHead(repoRoot, rel);
    }
  } catch (error) {
    // Releasing is itself allowed to fail (for example because a path unexpectedly became a
    // directory). Put back every copy already touched before propagating the failure; otherwise a
    // merge that never started could still discard root-side execution state.
    restoreRootWorkingCopies(repoRoot, snapshot);
    throw error;
  }
  return snapshot;
}

export function restoreRootWorkingCopies(repoRoot: string, snapshot: RootWorkingCopy[]): void {
  for (const { rel, content } of snapshot) {
    const absolute = resolve(repoRoot, rel);
    if (content === null) {
      rmSync(absolute, { recursive: true, force: true });
      continue;
    }
    mkdirSync(resolve(absolute, ".."), { recursive: true });
    writeFileSync(absolute, content);
  }
}

// `git merge --abort` (reset --merge) refuses to run when a tracked file's cached stat no longer
// matches the file even though its content is unchanged ("not uptodate"), which happens when another
// process in the same working tree (for example a routine) touches files during the merge. Refresh
// the index first so a stat-only drift cannot leave the tree mid-merge.
export function abortMerge(repoRoot: string): ReturnType<typeof gitResult> {
  gitResult(repoRoot, ["update-index", "-q", "--refresh"]);
  return gitResult(repoRoot, ["merge", "--abort"]);
}

// `controls/project-register/events/pjr-xxxx.yaml` 形式のイベントファイルなら表示 ID を返す。
function registerEventDisplayId(path: string): string | undefined {
  if (basename(dirname(path)) !== REGISTER_EVENTS_DIRNAME) return undefined;
  return displayIdFromRegisterEventFilename(basename(path));
}

// Resolve an in-progress merge whose conflicts are all on exec-branch-owned paths, then complete
// the merge commit. Register event files are resolved as the union of both sides and the matching
// ticket is rebuilt from the merge-target-only events; other paths take the exec branch side. Returns the resolved paths, or null when the
// merge has no conflicts (for example a hook rejection), conflicts on other paths, or cannot be
// completed; the caller then aborts the merge. The commit uses --no-verify because a regular
// `git merge` does not run pre-commit either, and only the item's own bookkeeping was resolved.
async function resolveBranchOwnedConflicts(params: {
  repoRoot: string;
  branchOwnedPaths: string[];
  message?: string;
}): Promise<string[] | null> {
  const { repoRoot } = params;
  const conflicted = zeroSeparatedPaths(repoRoot, ["diff", "--name-only", "--diff-filter=U", "-z"]);
  if (conflicted.length === 0) return null;
  const owned = new Set(params.branchOwnedPaths);
  if (conflicted.some((path) => !owned.has(path))) return null;
  const stagesOf = (path: string): (string | undefined)[] =>
    gitOutput(repoRoot, ["ls-files", "-u", "-z", "--", path])
      .split("\0")
      .filter(Boolean)
      .map((entry) => entry.split("\t")[0]?.split(" ")[2]);
  // イベントファイルは両側の和集合で解決し、対応する個票はイベントから再構築する。
  // 和集合で解決できないものは従来どおり exec branch 側で解決する。
  const handled = new Set<string>();
  for (const path of conflicted) {
    const displayId = registerEventDisplayId(path);
    if (!displayId) continue;
    const stages = stagesOf(path);
    if (!stages.includes("2") || !stages.includes("3")) continue;
    const ours = gitResult(repoRoot, ["show", `:2:${path}`]);
    const theirs = gitResult(repoRoot, ["show", `:3:${path}`]);
    if (ours.status !== 0 || theirs.status !== 0) continue;
    const union = unionRegisterEventLogs(
      String(ours.stdout),
      String(theirs.stdout),
      path,
      resolve(repoRoot, path),
    );
    if (!union.ok) {
      process.stdout.write(
        `  [integrate] could not union register events; using the exec branch side: ${union.reason}\n`,
      );
      continue;
    }
    writeFileSync(resolve(repoRoot, path), union.content, "utf8");
    if (gitResult(repoRoot, ["add", "--", path]).status !== 0) return null;
    handled.add(path);
    process.stdout.write(
      `  [integrate] merged register events as a union: ${path} ` +
        `(kept ${union.oursOnlyIds.size} event(s) only on the merge target)\n`,
    );
    const ticketPath = conflicted.find(
      (candidate) =>
        dirname(candidate) === dirname(dirname(path)) &&
        displayIdFromTicketFilename(basename(candidate)) === displayId,
    );
    if (!ticketPath || !stagesOf(ticketPath).includes("3")) continue;
    const ticket = gitResult(repoRoot, ["show", `:3:${ticketPath}`]);
    if (ticket.status !== 0) continue;
    const oursTicket = gitResult(repoRoot, ["show", `:2:${ticketPath}`]);
    let rebuilt: ReturnType<typeof rebuildRegisterTicketFromEvents>;
    try {
      rebuilt = rebuildRegisterTicketFromEvents(
        String(ticket.stdout),
        union.events,
        union.oursOnlyIds,
        oursTicket.status === 0 ? String(oursTicket.stdout) : undefined,
      );
    } catch (error) {
      process.stdout.write(
        `  [integrate] could not rebuild ${ticketPath} from events; using the exec branch side: ` +
          `${error instanceof Error ? error.message : String(error)}\n`,
      );
      continue;
    }
    writeFileSync(resolve(repoRoot, ticketPath), rebuilt.content, "utf8");
    if (gitResult(repoRoot, ["add", "--", ticketPath]).status !== 0) return null;
    handled.add(ticketPath);
    if (rebuilt.appliedFields.length > 0) {
      process.stdout.write(
        `  [integrate] rebuilt ${ticketPath} from merge-target events: ${rebuilt.appliedFields.join(", ")}\n`,
      );
    }
  }
  for (const path of conflicted) {
    if (handled.has(path)) continue;
    const stages = stagesOf(path);
    const step = stages.includes("3")
      ? gitResult(repoRoot, ["checkout", "--theirs", "--", path])
      : gitResult(repoRoot, ["rm", "--quiet", "--", path]);
    if (step.status !== 0) return null;
    if (stages.includes("3") && gitResult(repoRoot, ["add", "--", path]).status !== 0) return null;
  }
  const unresolved = zeroSeparatedPaths(repoRoot, ["diff", "--name-only", "--diff-filter=U", "-z"]);
  if (unresolved.length > 0) return null;
  const commit = await gitResultAsync(repoRoot, [
    "commit",
    "--no-verify",
    ...(params.message ? ["-m", params.message] : ["--no-edit"]),
  ]);
  return commit.status === 0 ? conflicted : null;
}

export const FOLDED_COMMITS_TRAILER = "Folded-Exec-Commits";
// commitlint の body-max-line-length（100）に収める。
const FOLDED_COMMIT_LINE_MAX = 100;

function foldedCommitLine(subject: string): string {
  const line = `${FOLDED_COMMITS_TRAILER}: ${subject}`;
  const chars = [...line];
  return chars.length <= FOLDED_COMMIT_LINE_MAX
    ? line
    : `${chars.slice(0, FOLDED_COMMIT_LINE_MAX - 1).join("")}…`;
}

// PJR-SX7G: 実行の途中の記帳（start の checkpoint、wait の後の取り込み、統合段の state など）は
// exec ブランチにだけ積み、統合の直前に 1 件の commit へ畳む。木は先端のまま、親は統合先との
// merge-base にするため、--no-ff の merge で統合先に入る commit は畳んだ 1 件と merge commit の
// 2 件になる。exec ブランチは worktree で checkout されたままでも、木が同じなので index と作業
// ツリーは変わらない。畳む前の先端は reflog に残る。畳む対象が 1 件以下なら何もしない。
export function foldExecBranchCommits(params: {
  repoRoot: string;
  branch: string;
  base: string;
  message: string;
}): { folded: string; previousTip: string } | null {
  const { repoRoot, branch, base } = params;
  const tip = gitOutput(repoRoot, ["rev-parse", "--verify", `${branch}^{commit}`]).trim();
  const subjects = gitOutput(repoRoot, ["log", "--reverse", "--format=%s", `${base}..${tip}`])
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  if (subjects.length <= 1) return null;
  const tree = gitOutput(repoRoot, ["rev-parse", "--verify", `${tip}^{tree}`]).trim();
  const message = [
    params.message.trim(),
    "",
    ...subjects.map((subject) => foldedCommitLine(subject)),
  ].join("\n");
  const folded = createIntegrationCommit(repoRoot, { tree, parents: [base], message });
  // 旧値を指定し、畳む間に別の process が exec ブランチを進めていたら失敗させる。
  gitOutput(repoRoot, [
    "update-ref",
    "-m",
    "specdojo: fold exec branch commits before integration",
    `refs/heads/${branch}`,
    folded,
    tip,
  ]);
  return { folded, previousTip: tip };
}

function foldBeforeMerge(
  repoRoot: string,
  branch: string,
  base: string,
  message: string,
): { folded: string; previousTip: string } | null {
  const fold = foldExecBranchCommits({ repoRoot, branch, base, message });
  if (fold) {
    process.stdout.write(
      `  [integrate] folded exec branch ${branch} into ${fold.folded.slice(0, 12)}\n`,
    );
  }
  return fold;
}

// 統合が完了しなかったときに、畳んだ exec ブランチを畳む前の先端へ戻す。再開の経路（grade の
// checkpoint の照合など）を畳む前と同じ履歴で通すため。
function restoreFoldedExecBranch(
  repoRoot: string,
  branch: string,
  fold: { folded: string; previousTip: string },
): void {
  const result = gitResult(repoRoot, [
    "update-ref",
    "-m",
    "specdojo: restore exec branch after failed integration",
    `refs/heads/${branch}`,
    fold.previousTip,
    fold.folded,
  ]);
  if (result.status !== 0) {
    process.stderr.write(
      `  [integrate] warning: could not restore ${branch} to ${fold.previousTip.slice(0, 12)} ` +
        `after a failed merge: ${String(result.stderr ?? "").trim()}\n`,
    );
  }
}

/** Trailer of a linear integration commit; its value is the exec branch tip that was integrated. */
export const INTEGRATED_EXEC_COMMIT_TRAILER = "Integrated-Exec-Commit";

// 1 件の commit を作って統合先を進める試行の上限（統合先が動いたときの作り直しを含む）。
const LINEAR_INTEGRATION_ATTEMPTS = 3;

// 追加の trailer を、末尾の `Refs:` 行の前（無ければ末尾）へ入れる。
function withTrailersBeforeRefs(message: string, trailers: readonly string[]): string {
  const lines = message.trimEnd().split("\n");
  const last = lines.at(-1) ?? "";
  if (/^Refs:\s/u.test(last)) return [...lines.slice(0, -1), ...trailers, last].join("\n");
  // 本文が trailer の段落で終わっていなければ、段落を分ける。
  const separator = /^[A-Za-z][A-Za-z0-9-]*: /u.test(last) && lines.length > 1 ? [] : [""];
  return [...lines, ...separator, ...trailers].join("\n");
}

// 1 件の統合の commit が `branch` の先端 `tip` を統合したことを、commit の文だけで確かめる
// （PJR-SQKP）。この判定で exec ブランチを消すため、runner が書いた位置の行だけを認める。
// - 最後の段落の、末尾の `Refs:` の直前の行が `Integrated-Exec-Commit: <tip>` と全体で一致する。
//   要約や理由にある同じ形の文は、ほかの段落か、行の途中になる。
// - その `Refs:` の項目の exec ブランチが `branch` である。リポジトリの値が付いていれば外して比べる
//   （PJR-PAA8）。どのリポジトリの commit かは `<tip>` がこのリポジトリの exec ブランチの先端と一致
//   することで決まるため、値が自分のものかは問わない。
// - 登録簿の記帳の commit（`Register-Event:`）でない。
function provesLinearIntegration(message: string, branch: string, tip: string): boolean {
  if (hasRegisterEventTrailer(message)) return false;
  const paragraphs = message.trimEnd().split(/\n[^\S\n]*\n/u);
  if (paragraphs.length < 2) return false;
  const lines = (paragraphs.at(-1) ?? "").split("\n");
  if (lines.at(-2) !== `${INTEGRATED_EXEC_COMMIT_TRAILER}: ${tip}`) return false;
  const item = refsLineTaskId(lines.at(-1) ?? "");
  return item !== undefined && branch === `exec/${worktreeNameFromTaskId(item)}`;
}

// PJR-797D: exec ブランチの成果を、統合先の先端を親にした 1 件の commit にする。木は統合先と
// exec ブランチの 3 方向 merge の結果で、作業ツリーと exec ブランチには触れない。呼び出し側が
// fast-forward で統合先を進めるため、統合先に入る commit はこの 1 件になる。次の場合は null を
// 返し、呼び出し側は畳んだ 1 件と merge commit の形（PJR-SX7G）で統合する。
// - 3 方向 merge が衝突する（記帳ファイルの衝突は merge の中で解決する）。
// - exec ブランチが統合先に無い commit を merge で取り込んでいる（祖先関係を merge commit で残す）。
// - 統合しても木が変わらない。
// - `pre-merge-commit` hook が動く。hook は merge 後の作業ツリーを読むが、この形は作業ツリーを
//   変えずに commit を作るため、Git の merge に任せる（PJR-SQKP）。
// - `Refs:` が exec ブランチの項目と合わず、後から統合済みと判定できない。
function prepareLinearIntegration(params: {
  repoRoot: string;
  branch: string;
  message: string;
}): string | null {
  const { repoRoot, branch } = params;
  if (runsPreMergeCommitHook(repoRoot)) {
    process.stdout.write("  [integrate] a pre-merge-commit hook is active; using a merge commit\n");
    return null;
  }
  const head = gitOutput(repoRoot, ["rev-parse", "--verify", "HEAD^{commit}"]).trim();
  const tip = gitOutput(repoRoot, ["rev-parse", "--verify", `${branch}^{commit}`]).trim();
  const revisions = (args: string[]): string[] =>
    gitOutput(repoRoot, ["rev-list", ...args, `${head}..${tip}`])
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
  if (revisions([]).length !== revisions(["--first-parent"]).length) {
    process.stdout.write(
      `  [integrate] ${branch} merged commits that the integration target lacks; using a merge commit\n`,
    );
    return null;
  }
  const merged = gitResult(repoRoot, ["merge-tree", "--write-tree", "--no-messages", head, tip]);
  const tree = String(merged.stdout ?? "")
    .split("\n")[0]
    ?.trim();
  if (merged.status !== 0 || !tree) return null;
  if (tree === gitOutput(repoRoot, ["rev-parse", "--verify", `${head}^{tree}`]).trim()) return null;
  const subjects = gitOutput(repoRoot, ["log", "--reverse", "--format=%s", `${head}..${tip}`])
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const message = withTrailersBeforeRefs(params.message, [
    ...subjects.map((subject) => foldedCommitLine(subject)),
    `${INTEGRATED_EXEC_COMMIT_TRAILER}: ${tip}`,
  ]);
  if (!provesLinearIntegration(message, branch, tip)) {
    process.stdout.write(
      `  [integrate] the message does not name the item of ${branch} in Refs:; using a merge commit\n`,
    );
    return null;
  }
  const commit = createIntegrationCommit(repoRoot, { tree, parents: [head], message });
  process.stdout.write(
    `  [integrate] integrating ${branch} as one commit ${commit.slice(0, 12)}\n`,
  );
  return commit;
}

/**
 * The commit on the first-parent chain of `target` that integrated `branch` as one linear commit
 * (PJR-797D), or null. The exec branch tip is not an ancestor of that commit, so the trailer is
 * what proves the integration; `provesLinearIntegration` says which line counts.
 */
export function linearIntegrationCommit(
  repoRoot: string,
  branch: string,
  target = "HEAD",
): string | null {
  const tip = gitResult(repoRoot, ["rev-parse", "--verify", "--quiet", `${branch}^{commit}`]);
  if (tip.status !== 0) return null;
  const tipSha = String(tip.stdout).trim();
  const base = gitResult(repoRoot, ["merge-base", target, tipSha]);
  if (base.status !== 0) return null;
  const found = gitResult(repoRoot, [
    "log",
    "--first-parent",
    "--format=%x00%H%x00%B",
    "--fixed-strings",
    `--grep=${INTEGRATED_EXEC_COMMIT_TRAILER}: ${tipSha}`,
    `${String(base.stdout).trim()}..${target}`,
  ]);
  if (found.status !== 0) return null;
  // `--grep` は候補を絞るだけで、文のどこにあっても一致する。
  const fields = String(found.stdout).split("\0").slice(1);
  let integrated: string | null = null;
  for (let index = 0; index + 1 < fields.length; index += 2) {
    if (provesLinearIntegration(fields[index + 1]!, branch, tipSha)) integrated = fields[index]!;
  }
  return integrated;
}

/** True when `branch` is contained in `target`, by ancestry or as a linear integration commit. */
export function isExecBranchContainedIn(
  repoRoot: string,
  branch: string,
  target = "HEAD",
): boolean {
  return (
    gitResult(repoRoot, ["merge-base", "--is-ancestor", branch, target]).status === 0 ||
    linearIntegrationCommit(repoRoot, branch, target) !== null
  );
}

// Merge the task exec branch into the branch currently checked out at repoRoot.
// Serializes with the scheduler lock so parallel merges do not race on root HEAD.
// `releaseRootPaths` are root-side working copies of bookkeeping files that the exec branch also
// carries (see releaseRootWorkingCopies); they are restored when the merge does not complete.
export async function mergeWorktreeIntoCurrent(params: {
  context: WorktreeOpsContext;
  worktree: ExecWorktree;
  taskId: string;
  message?: string;
  releaseRootPaths?: string[];
  // Paths owned by the exec branch (the item's own bookkeeping: ticket / event / plan / result).
  // When the merge conflicts only on these paths, the conflict is resolved with the exec branch
  // side (the latest bookkeeping after the resume) and the merge is completed instead of aborted.
  resolveConflictsWithBranchPaths?: string[];
  ffOnly?: boolean;
  dryRun?: boolean;
  failureLogPath?: string;
  // 指定すると、merge の直前に exec ブランチの commit をこの subject の 1 件へ畳む（PJR-SX7G）。
  foldMessage?: string;
  // true なら、統合先の先端を親にした 1 件の commit を fast-forward で入れる（PJR-797D）。
  // `message` がその commit の文になる。1 件にできないときは `foldMessage` の形で統合する。
  linear?: boolean;
}): Promise<void> {
  const { context, worktree, taskId } = params;
  assertCommitScope(context, worktree, taskId, { dryRun: params.dryRun });
  const targetBranch = currentBranch(context.repoRoot);
  if (targetBranch === worktree.branch) {
    throw new Error(`Merge must run from a branch other than ${worktree.branch}.`);
  }
  let lock: SchedulerLock | undefined;
  let released: RootWorkingCopy[] = [];
  let merged = false;
  let restoreStaged: (() => void) | undefined;
  let fold: { folded: string; previousTip: string } | null = null;
  let releasePaths = (params.releaseRootPaths ?? []).map((path) =>
    repoRelative(context.repoRoot, path),
  );
  const releasePathSet = new Set(releasePaths);
  try {
    if (!params.dryRun) {
      lock = await acquireSchedulerLockAsync(context.schedulePath, {
        actor: `worktree-merge:${targetBranch}`,
        ...integrationLockTiming(),
      });
    }
    // PJR-WNF1: ロックを待つ間に変わった設定も、merge（hook・filter・merge driver）の前に見つける。
    assertGitConfigUnchangedSinceRunStart([{ root: worktree.path }], "integration");
    assertNoLeftoverStagedChanges(context.repoRoot);
    if (!params.dryRun) {
      // Canonical grades may have been refreshed in the root after branching. Release only
      // the checkpoint copies; refuse to discard a newer root-side evaluation.
      const gradePaths = releasePaths.filter((path) =>
        isGradeCheckpointPath(path, repoRelative(context.repoRoot, context.executionPath)),
      );
      if (gradePaths.length > 0) {
        const base = gitOutput(context.repoRoot, ["merge-base", "HEAD", worktree.branch]).trim();
        const branchPaths = new Set(
          zeroSeparatedPaths(context.repoRoot, [
            "diff",
            "--no-renames",
            "--name-only",
            "-z",
            `${base}..${worktree.branch}`,
          ]),
        );
        // A grade for a different document may have appeared while the task was running.
        // Leave such root-side work in place; only release grades this branch will merge.
        const gradePathSet = new Set(gradePaths);
        releasePaths = releasePaths.filter(
          (path) => !gradePathSet.has(path) || branchPaths.has(path),
        );
        const sharedGradePaths = gradePaths.filter((path) => branchPaths.has(path));
        if (sharedGradePaths.length > 0) {
          const checkpoint = gitOutput(context.repoRoot, [
            "rev-list",
            "--reverse",
            "--first-parent",
            `${base}..${worktree.branch}`,
          ])
            .trim()
            .split("\n")[0];
          if (!checkpoint) throw new Error("Cannot identify grade checkpoint before merge");
          for (const path of sharedGradePaths) {
            const expected = gitResult(context.repoRoot, ["show", `${checkpoint}:${path}`]);
            const absolute = resolve(context.repoRoot, path);
            const current = existsSync(absolute) ? readFileSync(absolute, "utf8") : undefined;
            // A resumed review may have refreshed the grade onto the branch (PJR-ZSRD). The root
            // copy equal to the branch tip loses nothing when released.
            const merged = gitResult(context.repoRoot, ["show", `${worktree.branch}:${path}`]);
            if (
              (expected.status === 0 ? expected.stdout : undefined) !== current &&
              (merged.status === 0 ? merged.stdout : undefined) !== current
            ) {
              throw new Error(
                `Grade sidecar changed after checkpoint; reconcile before merge: ${path}`,
              );
            }
          }
        }
      }
      released = releaseRootWorkingCopies(context.repoRoot, releasePaths);
    }
    const dirty = commitTargetPaths(context, worktree, taskId);
    if (dirty.length > 0) {
      throw new Error(`Worktree has uncommitted commit-target changes: ${dirty.join(", ")}`);
    }
    const compareBase = gitOutput(context.repoRoot, ["merge-base", "HEAD", worktree.branch]).trim();
    const count = Number.parseInt(
      gitOutput(context.repoRoot, [
        "rev-list",
        "--count",
        `${compareBase}..${worktree.branch}`,
      ]).trim(),
      10,
    );
    if (!Number.isFinite(count) || count < 1) {
      throw new Error(`No commits to merge from ${worktree.branch}.`);
    }
    const mergePaths = new Set(
      zeroSeparatedPaths(context.repoRoot, [
        "diff",
        "--no-renames",
        "--name-only",
        "-z",
        `${compareBase}..${worktree.branch}`,
      ]),
    );
    const overlap = [...rootDirtyPaths(context.repoRoot)].filter(
      (path) => mergePaths.has(path) && !(params.dryRun && releasePathSet.has(path)),
    );
    if (overlap.length > 0) {
      throw new Error(`Current worktree changes overlap merge paths: ${overlap.join(", ")}`);
    }
    if (params.dryRun) {
      process.stdout.write(
        `[dry-run] git merge ${params.ffOnly ? "--ff-only" : params.message ? `--no-ff -m ${JSON.stringify(params.message)}` : "--no-ff --no-edit"} ${worktree.branch}\n`,
      );
      return;
    }
    let linearCommit: string | null;
    let mergeArgs: string[];
    let mergeResult: Awaited<ReturnType<typeof gitResultAsync>>;
    for (let attempt = 1; ; attempt += 1) {
      linearCommit =
        params.linear && params.message && !params.ffOnly
          ? prepareLinearIntegration({
              repoRoot: context.repoRoot,
              branch: worktree.branch,
              message: params.message,
            })
          : null;
      if (!linearCommit && params.foldMessage && !params.ffOnly) {
        fold = foldBeforeMerge(context.repoRoot, worktree.branch, compareBase, params.foldMessage);
      }
      restoreStaged ??= suspendStagedChanges(context.repoRoot);
      const args = linearCommit
        ? ["merge", "--ff-only", linearCommit]
        : params.ffOnly
          ? ["merge", "--ff-only", worktree.branch]
          : params.message
            ? ["merge", "--no-ff", "-m", params.message, worktree.branch]
            : ["merge", "--no-ff", "--no-edit", worktree.branch];
      mergeArgs = args;
      mergeResult = await timeWorktreeOperation("root-merge", () =>
        gitResultAsync(context.repoRoot, args),
      );
      if (mergeResult.status === 0 || !linearCommit || attempt >= LINEAR_INTEGRATION_ATTEMPTS) {
        break;
      }
      // ロックを通さない commit が統合先に入ると、作った commit では fast-forward できない。
      // 統合先が動いていれば、新しい先端の上で作り直す（PJR-SQKP）。
      const parent = gitOutput(context.repoRoot, ["rev-parse", `${linearCommit}^`]).trim();
      const head = gitOutput(context.repoRoot, ["rev-parse", "HEAD"]).trim();
      if (head === parent) break;
      process.stdout.write(
        `  [integrate] ${targetBranch} moved to ${head.slice(0, 12)} during the integration; ` +
          `rebuilding the commit (attempt ${attempt + 1}/${LINEAR_INTEGRATION_ATTEMPTS})\n`,
      );
    }
    if (mergeResult.status === 0) {
      merged = true;
    } else {
      const mergeOutput = [mergeResult.stdout, mergeResult.stderr]
        .filter((part): part is string => typeof part === "string" && part.length > 0)
        .join(mergeResult.stdout && mergeResult.stderr ? "\n" : "");
      const mergeInProgress =
        gitResult(context.repoRoot, ["rev-parse", "--verify", "--quiet", "MERGE_HEAD"]).status ===
        0;
      const resolved =
        mergeInProgress && !params.ffOnly && !linearCommit
          ? await resolveBranchOwnedConflicts({
              repoRoot: context.repoRoot,
              branchOwnedPaths: (params.resolveConflictsWithBranchPaths ?? []).map((path) =>
                repoRelative(context.repoRoot, path),
              ),
              message: params.message,
            })
          : null;
      if (resolved && resolved.length > 0) {
        merged = true;
        process.stdout.write(
          `  [integrate] resolved bookkeeping conflicts with ${worktree.branch}: ${resolved.join(", ")}\n`,
        );
        return;
      }
      const abortResult = mergeInProgress ? abortMerge(context.repoRoot) : undefined;

      if (params.failureLogPath) {
        mkdirSync(resolve(params.failureLogPath, ".."), { recursive: true });
        const abortOutput = abortResult
          ? [abortResult.stdout, abortResult.stderr]
              .filter((part): part is string => typeof part === "string" && part.length > 0)
              .join(abortResult.stdout && abortResult.stderr ? "\n" : "")
          : "";
        appendGitFailureLog(params.failureLogPath, [
          `=== ${new Date().toISOString()} git ${mergeArgs.join(" ")} ===`,
          `exit: ${mergeResult.status ?? "unknown"}`,
          "--- stdout ---",
          typeof mergeResult.stdout === "string" ? mergeResult.stdout : "",
          "--- stderr ---",
          typeof mergeResult.stderr === "string" ? mergeResult.stderr : "",
          "--- merge --abort ---",
          abortResult ? `exit: ${abortResult.status ?? "unknown"}` : "not required",
          abortOutput,
          "",
        ]);
      }

      const summary = summarizeGitHookFailure(mergeOutput);
      if (abortResult && abortResult.status !== 0) {
        const abortOutput = [abortResult.stdout, abortResult.stderr]
          .filter((part): part is string => typeof part === "string" && part.length > 0)
          .join("\n");
        const abortSummary = summarizeGitHookFailure(abortOutput);
        const instruction =
          `automatic git merge --abort failed; run git merge --abort manually in ` +
          `${context.repoRoot} before continuing`;
        process.stderr.write(`error: ${instruction}; ${abortSummary}\n`);
        throw new Error(`git merge failed: ${summary}; ${instruction}; ${abortSummary}`);
      }
      throw new Error(`git merge failed: ${summary}`);
    }
  } finally {
    try {
      restoreStaged?.();
    } finally {
      if (merged) await runBuildIfStaleAfterMerge(context.repoRoot);
      if (!merged && fold) restoreFoldedExecBranch(context.repoRoot, worktree.branch, fold);
      if (!merged && released.length > 0) restoreRootWorkingCopies(context.repoRoot, released);
      if (lock) releaseSchedulerLock(lock);
    }
  }
}

// Whether the task exec branch is already contained in the merge-target HEAD. The integrate
// stage retry uses this to stay idempotent: when a previous attempt merged but failed afterwards
// (for example while removing the worktree), re-running the merge would fail with "No commits to
// merge", so the retry skips the merge and continues with the remaining integration steps.
// exec ブランチが統合ブランチへ merge 済みかを判定する。ancestor 判定だけでは、exec ブランチが
// 作成直後（先端が統合ブランチ上の commit のまま）の場合も true になる。runner の統合は
// --no-ff で merge するため、merge 済みなら先端は HEAD の first-parent 連鎖には含まれない。
// 先端が first-parent 連鎖上にあるなら、task の commit がまだ無い状態とみなす。
export function isExecBranchMergedIntoCurrent(params: {
  context: WorktreeOpsContext;
  worktree: ExecWorktree;
}): boolean {
  const repoRoot = params.context.repoRoot;
  // PJR-797D: 1 件の commit で統合した exec ブランチは祖先にならず、trailer で見分ける。
  if (linearIntegrationCommit(repoRoot, params.worktree.branch) !== null) return true;
  const isAncestor =
    gitResult(repoRoot, ["merge-base", "--is-ancestor", params.worktree.branch, "HEAD"]).status ===
    0;
  if (!isAncestor) return false;
  const tip = gitResult(repoRoot, ["rev-parse", "--verify", `${params.worktree.branch}^{commit}`]);
  if (tip.status !== 0 || typeof tip.stdout !== "string") return false;
  const firstParentChain = gitOutput(repoRoot, ["rev-list", "--first-parent", "HEAD"])
    .split("\n")
    .map((line) => line.trim());
  return !firstParentChain.includes(tip.stdout.trim());
}

// Put a root path back to its HEAD state: tracked files are restored, paths absent from HEAD are
// removed (and unstaged if a hook or caller had staged them).
function restoreToHead(repoRoot: string, relPath: string): void {
  const tracked = gitResult(repoRoot, ["ls-files", "--error-unmatch", "--", relPath]).status === 0;
  if (tracked) {
    gitOutput(repoRoot, ["restore", "--source=HEAD", "--staged", "--worktree", "--", relPath]);
  } else {
    gitResult(repoRoot, ["reset", "--quiet", "--", relPath]);
    rmSync(resolve(repoRoot, relPath), { recursive: true, force: true });
  }
}
