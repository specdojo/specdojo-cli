import { spawn, spawnSync } from "node:child_process";
import { existsSync, lstatSync, readdirSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve, sep } from "node:path";
import { gitEnvironment } from "./git-environment.js";
import { refusedGitReason, type GitPointerSnapshot } from "./git-pointer.js";
import { stripTerminalControlSequences } from "./text.js";
import { appendRecordLog } from "./record-paths.js";
import { isRunLogPath } from "./run-records.js";

export { GIT_LOCAL_ENV_VARS, gitEnvironment } from "./git-environment.js";

// git serializes index access through .git/index.lock and fails immediately (no wait) when it
// cannot acquire it. Under `exec run --parallel`, the parent's root-index operations and the
// concurrent worktree commits (each firing lefthook pre-commit hooks that invoke git) contend
// for that lock, surfacing as "Unable to create '.../index.lock'". A failed lock acquisition
// happens before git mutates anything, so retrying the same command is safe and idempotent.
// 並行の run の統合や記帳と重なると、ロックは数百ミリ秒より長く保持される（PJR-G90K）。
// 手の commit の pre-commit hook が負荷の下で十数分ロックを握ることもあるため（PJR-964D）、
// 最初の 10 回は 1.5 秒間隔、その後は 5 秒間隔で、既定 20 分まで解放を待つ。
// ロックのファイルは消さない（実際に動いている git がありうる）。
export const INDEX_LOCK_RETRY_ATTEMPTS = 10;
export const INDEX_LOCK_RETRY_WAIT_MS = 1500;
export const INDEX_LOCK_LONG_RETRY_WAIT_MS = 5000;
export const DEFAULT_INDEX_LOCK_WAIT_MS = 20 * 60 * 1000;
// 待っている間の告知の間隔。最初の取り合いで 1 回告げ、その後はこの間隔で経過を出す。
export const INDEX_LOCK_PROGRESS_INTERVAL_MS = 30 * 1000;

let configuredIndexLockWaitMilliseconds = DEFAULT_INDEX_LOCK_WAIT_MS;

// exec-defaults の `run.git_index_lock_wait_seconds` を、この process の git 操作へ反映する。
// src/shared は exec を import できないため、exec 側の設定の読み込みから値を渡す。
export function configureIndexLockWait(milliseconds: number = DEFAULT_INDEX_LOCK_WAIT_MS): void {
  if (!Number.isFinite(milliseconds) || milliseconds < 0) {
    throw new Error(
      `index.lock wait must be a non-negative number of milliseconds: ${milliseconds}`,
    );
  }
  configuredIndexLockWaitMilliseconds = milliseconds;
}

export function indexLockWaitMilliseconds(): number {
  return configuredIndexLockWaitMilliseconds;
}
// dubious ownership と、`.git` がある cwd での not-a-repository は一時的に起き、すぐの
// 再試行では収まらないことがある（並行実行中の統合段で確認した）。両方で上限を共有する。
const TRANSIENT_GIT_RETRY_DELAYS_MS = [2000, 5000, 10000] as const;

// 英語の `Unable to create '<path>/index.lock': File exists.` に加え、翻訳された git の
// メッセージ（日本語など）でも引用符で囲まれた index.lock のパスが出るため、それも拾う。
// stderr には hook の出力も混ざるため、git が自分の失敗として出す行（行頭が `fatal: ` か
// `error: `）だけを読む。テストの失敗などに出た index.lock のパスは取り合いとみなさない（PJR-93PN）。
// i18n-exempt: git のメッセージの引用符。読み取りだけに使い、出力しない。
const INDEX_LOCK_FAILURE_LINE =
  /^(?:fatal|error): (?:Unable to create )?['"‘’“「]([^'"‘’“”「」\r\n]*index\.lock)['"’”」]/mu;

export function gitIndexLockPath(stderr: string): string | undefined {
  return INDEX_LOCK_FAILURE_LINE.exec(stderr)?.[1];
}

export function isGitIndexLockContention(stderr: string): boolean {
  return gitIndexLockPath(stderr) !== undefined;
}

// `git -c <key=value> commit` のような、値を別の引数で取る共通の指定を読み飛ばす。
function gitSubcommand(args: readonly string[]): string | undefined {
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]!;
    if (arg === "-c" || arg === "-C") index += 1;
    else if (!arg.startsWith("-")) return arg;
  }
  return undefined;
}

// hook の中の git が index.lock を取れないと、hook の出力にも git 自身の失敗と同じ行が出る。
// 終了コードと git の締めの行で hook の失敗を見分け、hook ごとやり直さない。commit と checkout は、
// 自分が index.lock を取れないとき 128 で終わり、hook の失敗では別のコードで終わる。
export function isGitHookFailure(
  args: readonly string[],
  status: number | null | undefined,
  stderr: string,
): boolean {
  if (status === null || status === undefined || status === 0) return false;
  switch (gitSubcommand(args)) {
    case "commit":
    case "checkout":
    case "switch":
      return status !== 128;
    case "merge":
      return /^Not committing merge; use 'git commit' to complete the merge\.\r?$/mu.test(stderr);
    default:
      return false;
  }
}

export function isGitDubiousOwnership(stderr: string): boolean {
  return /fatal:\s+detected dubious ownership in repository\b/i.test(stderr);
}

export function isGitNotRepositoryWithGitMetadata(stderr: string, repoRoot: string): boolean {
  if (!/\bnot a git repository\b/i.test(stderr)) return false;
  try {
    const metadata = lstatSync(join(resolve(repoRoot), ".git"));
    return metadata.isFile() || metadata.isDirectory();
  } catch {
    return false;
  }
}

// Synchronously block the thread. gitResult is intentionally spawnSync-based (blocking), and we
// want to wait for a contended index.lock to be released before retrying rather than busy-loop.
function sleepSync(milliseconds: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, milliseconds);
}

type RetryableGitResult = {
  status: number | null;
  stderr: unknown;
};

export type TransientGitRetryReason = "dubious ownership" | "not a git repository";

// Kept as a public compatibility type for callers that only consume retry timing.
export type DubiousOwnershipRetryNotice = {
  attempt: number;
  maxAttempts: number;
  waitMilliseconds: number;
};

export type TransientGitRetryNotice = DubiousOwnershipRetryNotice & {
  reason: TransientGitRetryReason | "index.lock contention";
  // index.lock の待機だけが持つ。経過は最初の取り合いからの時間、上限は待ち時間の設定。
  elapsedMilliseconds?: number;
  limitMilliseconds?: number;
  lockPath?: string;
};

export type IndexLockWaitOptions = {
  limitMilliseconds?: number;
  now?: () => number;
  // ロックを握るプロセスがいない（古いロックが残った）と判断できるときに true を返す。
  isLockOrphaned?: (lockPath: string) => boolean;
  // git の引数。hook の失敗を index.lock の取り合いと見分けるために使う。
  args?: readonly string[];
};

// 待つのをやめた理由を stderr の末尾へ足す。formatGitCommandFailure の要約は error 行を拾う。
function appendStderr<T extends RetryableGitResult>(result: T, line: string): T {
  const stderr = typeof result.stderr === "string" ? result.stderr : "";
  const separator = stderr === "" || stderr.endsWith("\n") ? "" : "\n";
  return { ...result, stderr: `${stderr}${separator}${line}\n` };
}

export function formatWaitDuration(milliseconds: number): string {
  const totalSeconds = Math.round(milliseconds / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes === 0) return `${seconds}s`;
  return seconds === 0 ? `${minutes}m` : `${minutes}m${seconds}s`;
}

// 告知の分母。短い間隔の回数に、残りの時間を長い間隔で割った回数を足す。
function indexLockMaxAttempts(limitMilliseconds: number): number {
  const shortPhase = INDEX_LOCK_RETRY_ATTEMPTS * INDEX_LOCK_RETRY_WAIT_MS;
  if (limitMilliseconds <= shortPhase) {
    return Math.max(1, Math.ceil(limitMilliseconds / INDEX_LOCK_RETRY_WAIT_MS));
  }
  return (
    INDEX_LOCK_RETRY_ATTEMPTS +
    Math.ceil((limitMilliseconds - shortPhase) / INDEX_LOCK_LONG_RETRY_WAIT_MS)
  );
}

// Linux の /proc から、名前が git のプロセスが 1 つでも動いているかを調べる。どのプロセスが
// ロックを握るかを git は記録しないため、git が 1 つも動いていないときだけ「握り手がいない」と
// みなす（hook を実行中の git commit も git として残る）。/proc を読めない環境では undefined。
export function hasRunningGitProcess(procRoot = "/proc"): boolean | undefined {
  let entries: string[];
  try {
    entries = readdirSync(procRoot);
  } catch {
    return undefined;
  }
  for (const entry of entries) {
    if (!/^\d+$/.test(entry)) continue;
    let name: string;
    try {
      name = readFileSync(join(procRoot, entry, "comm"), "utf8").trim();
    } catch {
      // 調べている間に終了したプロセスは数えない。
      continue;
    }
    if (name === "git" || name.startsWith("git-")) return true;
  }
  return false;
}

// git のプロセスを調べられない環境（macOS・Windows）で、ロックを古いとみなすまでの時間。
// 手の commit の hook は十数分ロックを握ることがあるため、それより十分に長くする。
const UNVERIFIED_INDEX_LOCK_STALE_MS = 60 * 60 * 1000;

// ロックのファイルが残っていて、git のプロセスが 1 つも動いていなければ古いロックとみなす。
// プロセスを調べられないときは、ファイルの更新時刻で判断する。
export function isIndexLockOrphaned(lockPath: string, procRoot = "/proc"): boolean {
  const lock = statSync(lockPath, { throwIfNoEntry: false });
  if (!lock) return false;
  const running = hasRunningGitProcess(procRoot);
  if (running !== undefined) return !running;
  return Date.now() - lock.mtimeMs > UNVERIFIED_INDEX_LOCK_STALE_MS;
}

export type TransientGitRecovery = (reason: TransientGitRetryReason) => boolean;

export function transientGitFailureReason(
  stderr: string,
  repoRoot?: string,
): TransientGitRetryReason | undefined {
  if (isGitDubiousOwnership(stderr)) return "dubious ownership";
  if (repoRoot !== undefined && isGitNotRepositoryWithGitMetadata(stderr, repoRoot)) {
    return "not a git repository";
  }
  return undefined;
}

type GitRetryStep<T> = { kind: "done"; result: T } | { kind: "retry"; waitMilliseconds: number };

// 再試行の判断だけを持つ。同期の runGitWithTransientRetry と非同期の
// runGitWithTransientRetryAsync が同じ判断で待ち、待ち方だけを変える（PJR-P8SX）。
function gitTransientRetryPolicy<T extends RetryableGitResult>(
  onTransientFailureRetry: (notice: TransientGitRetryNotice) => void,
  repoRoot: string | undefined,
  recoverFromTransientFailure: TransientGitRecovery | undefined,
  indexLockWait: IndexLockWaitOptions,
): (result: T) => GitRetryStep<T> {
  const limitMilliseconds = indexLockWait.limitMilliseconds ?? indexLockWaitMilliseconds();
  const now = indexLockWait.now ?? Date.now;
  const isLockOrphaned = indexLockWait.isLockOrphaned ?? isIndexLockOrphaned;
  let indexLockRetries = 0;
  let indexLockStartedAt: number | undefined;
  let nextProgressAt = 0;
  let transientFailureRetries = 0;
  return (result) => {
    if (result.status === 0) return { kind: "done", result };
    const stderr = typeof result.stderr === "string" ? result.stderr : "";
    const transientFailure = transientGitFailureReason(stderr, repoRoot);
    if (transientFailure !== undefined) {
      // Some multi-step Git commands can finish their mutation before a later ownership check
      // reports a transient failure. Give those commands a chance to verify/reconcile their
      // postcondition before blindly repeating a non-idempotent operation.
      if (recoverFromTransientFailure?.(transientFailure)) {
        return { kind: "done", result: { ...result, status: 0, stderr: "" } as T };
      }
      if (transientFailureRetries < TRANSIENT_GIT_RETRY_DELAYS_MS.length) {
        const waitMilliseconds = TRANSIENT_GIT_RETRY_DELAYS_MS[transientFailureRetries];
        transientFailureRetries += 1;
        onTransientFailureRetry({
          attempt: transientFailureRetries,
          maxAttempts: TRANSIENT_GIT_RETRY_DELAYS_MS.length,
          waitMilliseconds,
          reason: transientFailure,
        });
        return { kind: "retry", waitMilliseconds };
      }
    }
    if (
      !isGitIndexLockContention(stderr) ||
      isGitHookFailure(indexLockWait.args ?? [], result.status, stderr)
    ) {
      return { kind: "done", result };
    }

    const lockPath = gitIndexLockPath(stderr);
    indexLockStartedAt ??= now();
    const elapsedMilliseconds = now() - indexLockStartedAt;
    if (elapsedMilliseconds >= limitMilliseconds) {
      return {
        kind: "done",
        result: appendStderr(
          result,
          `error: index.lock was not released within ${formatWaitDuration(limitMilliseconds)}` +
            " (run.git_index_lock_wait_seconds in exec-defaults)",
        ),
      };
    }
    // 短い取り合いの間は古いロックか判断しない（git の起動と終了の合間に見えうる）。
    if (indexLockRetries >= INDEX_LOCK_RETRY_ATTEMPTS && lockPath && isLockOrphaned(lockPath)) {
      return {
        kind: "done",
        result: appendStderr(
          result,
          `error: index.lock looks stale: no git process is known to hold ${lockPath}` +
            ` after ${formatWaitDuration(elapsedMilliseconds)};` +
            " remove it after confirming no git uses the repository",
        ),
      };
    }
    const interval =
      indexLockRetries < INDEX_LOCK_RETRY_ATTEMPTS
        ? INDEX_LOCK_RETRY_WAIT_MS
        : INDEX_LOCK_LONG_RETRY_WAIT_MS;
    const waitMilliseconds = Math.min(interval, limitMilliseconds - elapsedMilliseconds);
    indexLockRetries += 1;
    if (indexLockRetries === 1 || elapsedMilliseconds >= nextProgressAt) {
      nextProgressAt =
        (Math.floor(elapsedMilliseconds / INDEX_LOCK_PROGRESS_INTERVAL_MS) + 1) *
        INDEX_LOCK_PROGRESS_INTERVAL_MS;
      onTransientFailureRetry({
        attempt: indexLockRetries,
        maxAttempts: indexLockMaxAttempts(limitMilliseconds),
        waitMilliseconds,
        reason: "index.lock contention",
        elapsedMilliseconds,
        limitMilliseconds,
        ...(lockPath ? { lockPath } : {}),
      });
    }
    return { kind: "retry", waitMilliseconds };
  };
}

export function runGitWithTransientRetry<T extends RetryableGitResult>(
  run: () => T,
  onTransientFailureRetry: (notice: TransientGitRetryNotice) => void = () => undefined,
  sleep: (milliseconds: number) => void = sleepSync,
  repoRoot?: string,
  recoverFromTransientFailure?: TransientGitRecovery,
  indexLockWait: IndexLockWaitOptions = {},
): T {
  const next = gitTransientRetryPolicy<T>(
    onTransientFailureRetry,
    repoRoot,
    recoverFromTransientFailure,
    indexLockWait,
  );
  let result = run();
  for (;;) {
    const step = next(result);
    if (step.kind === "done") return step.result;
    sleep(step.waitMilliseconds);
    result = run();
  }
}

// 同期版と同じ判断で再試行し、待つ間も event loop を止めない（PJR-P8SX）。
export async function runGitWithTransientRetryAsync<T extends RetryableGitResult>(
  run: () => Promise<T>,
  onTransientFailureRetry: (notice: TransientGitRetryNotice) => void = () => undefined,
  repoRoot?: string,
  recoverFromTransientFailure?: TransientGitRecovery,
  indexLockWait: IndexLockWaitOptions = {},
): Promise<T> {
  const next = gitTransientRetryPolicy<T>(
    onTransientFailureRetry,
    repoRoot,
    recoverFromTransientFailure,
    indexLockWait,
  );
  let result = await run();
  for (;;) {
    const step = next(result);
    if (step.kind === "done") return step.result;
    await new Promise((resolveWait) => setTimeout(resolveWait, step.waitMilliseconds));
    result = await run();
  }
}

// spawnSync の既定の maxBuffer（1 MiB）では、未追跡のファイルが多い作業場所の
// `git status --porcelain` などが打ち切られ、子プロセスが SIGTERM で止められる。
export const GIT_OUTPUT_MAX_BUFFER = 256 * 1024 * 1024;

// 一時的な失敗の判定は git の英語の文を見るため、gitResult と gitResultAsync は LANGUAGE=C で
// 表示の翻訳だけを止める。LC_ALL=C は文字の扱い（LC_CTYPE）と、git が起動する hook の環境まで
// 変えるため使わない（PJR-3WFM）。
// A root whose `.git` an agent pointed elsewhere: fail like Git does, without starting it and
// without the retry that "not a git repository" would otherwise get.
function refusedGitResult(reason: string): ReturnType<typeof spawnSync> {
  const stderr = `fatal: ${reason}\n`;
  return { pid: 0, output: [null, "", stderr], stdout: "", stderr, status: 128, signal: null };
}

export function gitResult(
  repoRoot: string,
  args: string[],
  recoverFromTransientFailure?: TransientGitRecovery,
  // 隔離済みの Git 環境へ足す変数（統合の commit の LEFTHOOK_EXCLUDE など）。
  extraEnv?: Readonly<Record<string, string>>,
): ReturnType<typeof spawnSync> {
  const cwd = resolve(repoRoot);
  const refused = refusedGitReason(cwd);
  if (refused) return refusedGitResult(refused);
  const run = (): ReturnType<typeof spawnSync> =>
    spawnSync("git", ["-C", cwd, ...args], {
      // `-C` だけに依存せず、子プロセス自体も対象 repository から起動する。linked worktree の
      // `.git` が相対 gitdir の場合も、resume 中の diff を runner の cwd から切り離す。
      cwd,
      encoding: "utf8",
      env: { ...gitEnvironment(), LANGUAGE: "C", ...extraEnv },
      maxBuffer: GIT_OUTPUT_MAX_BUFFER,
      stdio: ["ignore", "pipe", "pipe"],
    });

  return runGitWithTransientRetry(
    run,
    gitRetryNotice(repoRoot, args),
    sleepSync,
    cwd,
    recoverFromTransientFailure,
    { args },
  );
}

/**
 * 再試行せずに Git の状態を 1 回だけ読む。gitResult は「リポジトリでない」も一時的な失敗とみなして
 * 待つため、`git init` の前でも流れるコマンド（`init` など）の確かめにはこちらを使う。
 */
export function gitProbe(
  repoRoot: string,
  args: string[],
): { status: number | null; stdout: string } {
  const cwd = resolve(repoRoot);
  if (refusedGitReason(cwd)) return { status: 128, stdout: "" };
  const { status, stdout } = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    env: gitEnvironment(),
    stdio: ["ignore", "pipe", "ignore"],
  });
  return { status, stdout: (stdout ?? "").trim() };
}

/**
 * Read the config or the refs of the repository a snapshot names, without looking at the `.git` of
 * a working tree and without the global config. It is the one way to run Git that the refusal does
 * not stop: after an agent changed `.git` or the global config, the runner still has to find out
 * whether it changed the shared config too. Pass only commands that start no program a config names
 * (`config --list`, `for-each-ref`, `rev-parse`).
 */
export function gitResultInSnapshotRepository(
  pointer: Pick<GitPointerSnapshot, "gitDir" | "commonDir">,
  args: string[],
): ReturnType<typeof spawnSync> {
  // The linked worktree's own directory may be gone; the common directory answers in its place.
  // Without either, no repository is left, and only a command that names its file can answer.
  const gitDir = [pointer.gitDir, pointer.commonDir].find(
    (directory) => directory !== "" && existsSync(join(directory, "HEAD")),
  );
  return spawnSync("git", args, {
    cwd: gitDir ?? tmpdir(),
    encoding: "utf8",
    env: {
      ...gitEnvironment(),
      LANGUAGE: "C",
      // Git takes "/dev/null" on Windows too. As the Git directory it means "no repository".
      ...(gitDir === undefined
        ? { GIT_DIR: "/dev/null" }
        : { GIT_DIR: gitDir, GIT_COMMON_DIR: pointer.commonDir || gitDir }),
      GIT_CONFIG_GLOBAL: "/dev/null",
    },
    maxBuffer: GIT_OUTPUT_MAX_BUFFER,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

export function gitRetryNotice(
  repoRoot: string,
  args: readonly string[],
): (notice: TransientGitRetryNotice) => void {
  return (notice) => {
    const { attempt, maxAttempts, waitMilliseconds, reason } = notice;
    const summary = summarizeGitArguments(args);
    if (notice.elapsedMilliseconds !== undefined && notice.limitMilliseconds !== undefined) {
      const lock = notice.lockPath ? `, lock: ${notice.lockPath}` : "";
      process.stderr.write(
        "warning: waiting for index.lock to be released" +
          ` (elapsed ${formatWaitDuration(notice.elapsedMilliseconds)}` +
          ` / limit ${formatWaitDuration(notice.limitMilliseconds)}${lock}` +
          `, cwd: ${repoRoot}${summary ? `, args: ${summary}` : ""})\n`,
      );
      return;
    }
    process.stderr.write(
      `warning: git command failed with ${reason}; retrying in ${waitMilliseconds / 1000}s` +
        ` (attempt ${attempt}/${maxAttempts}, cwd: ${repoRoot}${summary ? `, args: ${summary}` : ""})\n`,
    );
  };
}

export interface GitAsyncResult extends GitProcessOutcome {
  stdout: string;
  stderr: string;
}

// gitResult と同じ引数・環境・再試行で git を非同期に起動する。commit の hook のように長く
// かかる git を、並行する別タスクの親の検証の終わりの検出を止めずに待つ（PJR-P8SX）。
export async function gitResultAsync(
  repoRoot: string,
  args: string[],
  recoverFromTransientFailure?: TransientGitRecovery,
  extraEnv?: Readonly<Record<string, string>>,
): Promise<GitAsyncResult> {
  const cwd = resolve(repoRoot);
  const refused = refusedGitReason(cwd);
  if (refused) return { status: 128, signal: null, stdout: "", stderr: `fatal: ${refused}\n` };
  const run = (): Promise<GitAsyncResult> =>
    new Promise((resolveRun) => {
      const stdout: Buffer[] = [];
      const stderr: Buffer[] = [];
      let size = 0;
      let error: Error | undefined;
      const child = spawn("git", ["-C", cwd, ...args], {
        cwd,
        env: { ...gitEnvironment(), LANGUAGE: "C", ...extraEnv },
        stdio: ["ignore", "pipe", "pipe"],
      });
      const collect = (chunks: Buffer[]) => (chunk: Buffer) => {
        size += chunk.length;
        if (size > GIT_OUTPUT_MAX_BUFFER) {
          error ??= Object.assign(new Error("git output exceeded maxBuffer"), { code: "ENOBUFS" });
          child.kill("SIGTERM");
          return;
        }
        chunks.push(chunk);
      };
      child.stdout.on("data", collect(stdout));
      child.stderr.on("data", collect(stderr));
      child.on("error", (spawnError) => {
        error ??= spawnError;
      });
      child.on("close", (status, signal) => {
        resolveRun({
          status,
          signal,
          ...(error ? { error } : {}),
          stdout: Buffer.concat(stdout).toString("utf8"),
          stderr: Buffer.concat(stderr).toString("utf8"),
        });
      });
    });

  return runGitWithTransientRetryAsync(
    run,
    gitRetryNotice(repoRoot, args),
    cwd,
    recoverFromTransientFailure,
    { args },
  );
}

// git 失敗メッセージは register イベントの reason、result の block_reason、実行ログの一覧行の
// いずれでも長さ上限で切り詰められて記録される。commit のように pathspec が全件並ぶコマンドでは、
// 引数をそのまま連ねると失敗原因（stderr）が上限の外へ押し出されて残らない。原因を先頭付近へ置き、
// 引数は pathspec を件数へ要約したうえで末尾に添える。
const MAX_GIT_ARGUMENT_LENGTH = 40;
const MAX_GIT_ARGUMENT_SUMMARY_LENGTH = 120;

function abbreviate(value: string, limit: number): string {
  return value.length <= limit ? value : `${value.slice(0, Math.max(0, limit - 1))}…`;
}

// `--` 以降の pathspec は件数へ、それ以外の引数は 1 件ずつ長さを制限して要約する。
export function summarizeGitArguments(args: readonly string[]): string {
  const separatorIndex = args.indexOf("--");
  const head = separatorIndex === -1 ? args : args.slice(0, separatorIndex);
  // 複数行の commit message などは 1 行へ畳む。改行が残ると要約が失敗理由の行から離れ、
  // 出力の最後の行が引数の断片だけになって失敗に気づきにくい（PJR-Y3XS）。
  const parts = head.map((arg) =>
    abbreviate(arg.replace(/\s+/g, " ").trim(), MAX_GIT_ARGUMENT_LENGTH),
  );
  if (separatorIndex !== -1) {
    const pathCount = args.length - separatorIndex - 1;
    parts.push(`-- ${pathCount} ${pathCount === 1 ? "path" : "paths"}`);
  }
  return abbreviate(parts.join(" "), MAX_GIT_ARGUMENT_SUMMARY_LENGTH);
}

// git は進捗を `\r` で上書きしながら stderr へ書く（`Updating files: 52% (2412/4638)` など）。
// 失敗理由へ stderr 全文を載せると進捗が文字数を占有し、register の block_reason が
// 切り詰められた際に、進捗の後ろへ出る原因行が失われる。行ごとに `\r` の最終表示だけを
// 残し、進捗だけの行を落としたうえで、原因が書かれる側から行を採る。
const GIT_PROGRESS_LINE =
  /^(?:remote: )?(?:Updating files|Receiving objects|Resolving deltas|Counting objects|Compressing objects|Writing objects|Enumerating objects|Checking out files|Unpacking objects|Filtering content)\b.*?\d+%/u;

const GIT_CAUSE_LINE =
  /(?:\bfatal\b|\berror\b|\bwarning\b|\bCONFLICT\b|\bdenied\b|\bNo space left\b)/i;

const GIT_FAILURE_REASON_MAX_LENGTH = 400;

export function summarizeGitStderr(
  stderr: string,
  maxLength: number = GIT_FAILURE_REASON_MAX_LENGTH,
): string {
  const lines = stripTerminalControlSequences(stderr)
    .split("\n")
    // `\r` は同じ行の上書きを表すため、最後に表示された内容だけを残す。
    .map((line) => line.split("\r").at(-1) ?? "")
    .map((line) => line.trim())
    .filter((line) => line !== "" && !GIT_PROGRESS_LINE.test(line));
  if (lines.length === 0) return "";

  const causes = lines.filter((line) => GIT_CAUSE_LINE.test(line));
  // 原因を示す行が無い場合は、進捗の後ろに残った末尾側の行を採る。先頭は
  // `Preparing worktree ...` のような手順の告知で、失敗の原因を含まない。
  const selected = causes.length > 0 ? causes : lines.slice(-2);
  const joined = selected.join(" / ");
  return joined.length <= maxLength ? joined : `${joined.slice(0, maxLength - 1)}…`;
}

export interface GitProcessOutcome {
  status: number | null;
  signal: NodeJS.Signals | null;
  error?: Error;
}

export interface GitCommandOutcome extends GitProcessOutcome {
  stdout?: unknown;
  stderr?: unknown;
}

// 起動の失敗や出力の上限超過（ENOBUFS）では stderr が空になるため、spawnSync の
// error と signal から原因を組み立てる。git 自身が終了コードを返した場合は空文字を返す。
export function describeGitProcessFailure(outcome: GitProcessOutcome): string {
  const parts: string[] = [];
  const error = outcome.error;
  if (error) {
    const code = "code" in error && typeof error.code === "string" ? error.code : undefined;
    const message = error.message.trim();
    if (code === "ENOBUFS") {
      parts.push(`output exceeded maxBuffer (ENOBUFS): ${message}`);
    } else if (code && !message.includes(code)) {
      parts.push(`${code}: ${message}`);
    } else {
      parts.push(message || "spawn error");
    }
  }
  if (outcome.signal) parts.push(`terminated by signal ${outcome.signal}`);
  return parts.join("; ");
}

export function formatGitCommandFailure(
  args: readonly string[],
  stderr: string,
  processFailure = "",
  // 渡すと hook の失敗を見分け、index.lock の案内を付けない。
  status?: number | null,
): string {
  const subcommandIndex = args.findIndex((arg) => !arg.startsWith("-"));
  const label = subcommandIndex === -1 ? "git" : `git ${args[subcommandIndex]}`;
  const summary = summarizeGitArguments(
    subcommandIndex === -1
      ? args
      : [...args.slice(0, subcommandIndex), ...args.slice(subcommandIndex + 1)],
  );
  const detail = summary ? ` (args: ${summary})` : "";
  // gitResult は index.lock の取り合いをやり直したうえで失敗を返す。どのロックが残っていたかを
  // 要約の切り詰めに左右されず先頭に残す（ロックは runner が消さないため、人が確かめる手掛かり）。
  const lockPath = isGitHookFailure(args, status, stderr) ? undefined : gitIndexLockPath(stderr);
  // 原因の候補: 手の commit などの hook がまだ動いている、または異常終了した git の古いロック。
  const lockNotice = lockPath
    ? `index.lock is still held (lock: ${lockPath};` +
      " a git hook such as pre-commit may still be running, or a crashed git left a stale lock)"
    : "";
  const cause = [processFailure.trim(), lockNotice, summarizeGitStderr(stderr)]
    .filter((part) => part !== "")
    .join(" / ");
  return cause ? `${label} failed: ${cause}${detail}` : `${label} failed${detail}`;
}

// gitResult を直接扱う呼び出し元でも、gitOutput と同じ stderr 要約に加えて終了コードを
// 必ず残す。status が null の起動失敗・signal 終了では describeGitProcessFailure が原因を補う。
export function formatGitResultFailure(args: readonly string[], result: GitCommandOutcome): string {
  const stderr = typeof result.stderr === "string" ? result.stderr : "";
  const processFailure = [`exit ${result.status ?? "unknown"}`, describeGitProcessFailure(result)]
    .filter(Boolean)
    .join("; ");
  return formatGitCommandFailure(args, stderr, processFailure, result.status);
}

// core.autocrlf=true（Windows の既定）などで git が出す改行の警告と、古い git が続けて出す説明の
// 行。commit を止めた原因ではない。
const GIT_LINE_ENDING_NOTICE =
  /^(?:warning: (?:in the working copy of '.*', )?(?:LF will be replaced by CRLF|CRLF will be replaced by LF)\b|The file will have its original line endings in your working directory\.?$)/u;

function isHookDecoration(line: string): boolean {
  return (
    /^(?:hook output|summary:|exit status\b|failed steps?:|skip(?:ped)?\b)/i.test(line) ||
    /^[✓✔✗✘✕❯▶]+$/u.test(line)
  );
}

// lefthook などの hook 出力から、block reason に載せる失敗ステップ名と最初のエラー行を
// 取り出し、Vitest の失敗テスト名・集計があれば末尾から補う。罫線は監査ログには
// 残す一方、短い理由には混ぜない。
export function summarizeGitHookFailure(output: string): string {
  const allLines = stripTerminalControlSequences(output)
    .split(/\r?\n/)
    .map((line) =>
      line
        .trim()
        .replace(/^[│┃║╎┆┊┋┇┌┐└┘├┤┬┴┼╭╮╰╯┏┓┗┛─━═\s]+/u, "")
        .replace(/[│┃║╎┆┊┋┇┌┐└┘├┤┬┴┼╭╮╰╯┏┓┗┛─━═\s]+$/u, "")
        .trim(),
    )
    .filter(Boolean);
  if (allLines.length === 0) return "unknown hook failure";
  // 改行の警告は除いて選ぶ。ほかに理由になる行が無いときだけ、警告を残して理由に使う。
  const withoutNotices = allLines.filter((line) => !GIT_LINE_ENDING_NOTICE.test(line));
  const lines = withoutNotices.some((line) => !isHookDecoration(line) && !/[❯▶]\s*$/u.test(line))
    ? withoutNotices
    : allLines;

  const stepHeaders: Array<{ step: string; index: number }> = [];
  for (const [index, line] of lines.entries()) {
    const match = line.match(/^(.+?)\s*[❯▶]\s*$/u);
    if (match) stepHeaders.push({ step: match[1]!.trim(), index });
  }
  // parallel: true の lefthook は成功した step の出力も並べるため、最初の step 見出しが
  // 失敗した step とは限らない。末尾の summary で失敗印（🥊 など）が付いた step を優先する。
  const failedSteps = lines
    // step 名には空白や括弧を含む description も使われる。末尾の所要時間だけを除く。
    .map((line) => line.match(/^(?:🥊|✗|✘|✕|❌)️?\s*(.+?)(?:\s+\([\d.]+\s+seconds?\))?$/u)?.[1])
    .filter((name): name is string => name !== undefined && !/^lefthook(?:\s|$)/u.test(name));
  const selected =
    stepHeaders.find((header) => failedSteps.includes(header.step)) ?? stepHeaders[0];
  const step = selected?.step ?? failedSteps[0] ?? "";
  const stepIndex = selected?.index ?? -1;
  const sectionEnd =
    selected === undefined
      ? lines.length
      : (stepHeaders.find((header) => header.index > selected.index)?.index ?? lines.length);

  const isCandidate = (line: string): boolean =>
    line !== step && !isHookDecoration(line) && !/[❯▶]\s*$/u.test(line);
  const sectionLines = lines.slice(stepIndex + 1, sectionEnd).filter(isCandidate);
  // 整形ツールが出す "(unchanged)" などの進捗行より、error を含む行を最初のエラーとして選ぶ。
  // テストの失敗（FAIL の行）があるときは、それが原因なので error を含む行より優先する。
  // 引数の誤りを確かめるテストの通常の出力（unknown option など）を原因と読み違えないため。
  // 型検査などの診断（error TS1234）は位置つきの原因なので、FAIL の行よりさらに優先する。
  const errorLine =
    sectionLines.find((line) => /\berror TS\d+/u.test(line)) ??
    lines.find((line) => /^FAIL\b/u.test(line)) ??
    sectionLines.find((line) => /\berror\b/i.test(line)) ??
    sectionLines[0] ??
    lines.slice(stepIndex + 1).find(isCandidate);

  const primary =
    step && errorLine
      ? `${step}: ${errorLine}`
      : step ||
        (lines.find((line) => /(?:\bCONFLICT\b|\bfatal:|\berror:|\bfailed\b)/i.test(line)) ??
          lines.find((line) => !isHookDecoration(line)) ??
          lines[0]!);
  const tail = lines
    .filter((line) => /^(?:FAIL\b|Test Files\b|Tests\b)/iu.test(line))
    .filter((line) => !primary.includes(line))
    .slice(-3);
  const summary = [primary, ...tail].join("; ");
  const limit = 400;
  if (summary.length <= limit) return summary;
  const marker = " … ";
  const retained = limit - marker.length;
  return `${summary.slice(0, Math.ceil(retained / 2))}${marker}${summary.slice(-Math.floor(retained / 2))}`;
}

/** Appends redacted Git/hook diagnostics to a run-scoped evidence log. */
export function appendGitFailureLog(path: string | undefined, lines: readonly string[]): void {
  if (!path) return;
  appendRecordLog(path, `${lines.join("\n")}\n`);
}

/** Appends a complete gitResult failure record while keeping the caller's operation label. */
export function appendGitResultFailureLog(
  path: string | undefined,
  label: string,
  result: GitCommandOutcome,
): void {
  appendGitFailureLog(path, [
    `=== ${new Date().toISOString()} ${label} ===`,
    `exit: ${result.status ?? "unknown"}`,
    `signal: ${result.signal ?? "none"}`,
    `error: ${result.error?.message ?? "none"}`,
    "--- stdout ---",
    typeof result.stdout === "string" ? result.stdout : "",
    "--- stderr ---",
    typeof result.stderr === "string" ? result.stderr : "",
    "",
  ]);
}

// message は block reason 向けに要約する一方、調査に必要な stderr 全文は失わない。
export class GitCommandError extends Error {
  constructor(
    message: string,
    readonly args: readonly string[],
    readonly stderr: string,
  ) {
    super(message);
    this.name = "GitCommandError";
  }
}

export function gitOutput(
  repoRoot: string,
  args: string[],
  recoverFromTransientFailure?: TransientGitRecovery,
): string {
  const result = gitResult(repoRoot, args, recoverFromTransientFailure);
  if (result.status !== 0 || result.error) {
    const stderr = typeof result.stderr === "string" ? result.stderr : "";
    throw new GitCommandError(
      formatGitCommandFailure(args, stderr, describeGitProcessFailure(result), result.status),
      args,
      stderr,
    );
  }
  return typeof result.stdout === "string" ? result.stdout : "";
}

export function repoRelative(repoRoot: string, path: string): string {
  const value = relative(repoRoot, path);
  if (!value || value === ".." || value.startsWith(`..${sep}`)) {
    throw new Error(`Path is outside repository root: ${path}`);
  }
  return value.split(sep).join("/");
}

/**
 * Paths with uncommitted changes, including untracked files. Without `pathspecs` the whole
 * worktree is scanned; with them only those repo-relative paths are inspected (literally, so
 * glob characters in file names are not expanded). An empty `pathspecs` list scans nothing.
 *
 * Untracked run logs are left out, as if `.gitignore` listed them: callers commit what this
 * returns, and a repository whose `.gitignore` predates that rule must not commit them either.
 * Logs that are already tracked are reported like any other file. `includeRunLogs` reports all.
 */
export function worktreeStatusPaths(
  repoRoot: string,
  pathspecs?: readonly string[],
  options: { includeRunLogs?: boolean } = {},
): string[] {
  if (pathspecs && pathspecs.length === 0) return [];
  const args = ["status", "--porcelain=v1", "-z", "--untracked-files=all"];
  const output = gitOutput(
    repoRoot,
    pathspecs ? ["--literal-pathspecs", ...args, "--", ...pathspecs] : args,
  );
  const records = output.split("\0").filter(Boolean);
  const paths: string[] = [];
  for (let index = 0; index < records.length; index++) {
    const record = records[index];
    if (record.length < 4) continue;
    const status = record.slice(0, 2);
    if (status === "??" && !options.includeRunLogs && isRunLogPath(record.slice(3))) continue;
    paths.push(record.slice(3));
    if ((status.includes("R") || status.includes("C")) && records[index + 1]) {
      paths.push(records[++index]);
    }
  }
  return paths;
}

/**
 * Pathspecs that match exactly these paths, so that `*`, `[` or a leading `:` in a file name does
 * not select other files. `git --literal-pathspecs` is not used for commands that run hooks: it
 * reaches the hooks through the environment and disables the globs they use themselves.
 */
export function literalPathspecs(paths: readonly string[]): string[] {
  return paths.map((path) => `:(literal)${path}`);
}

function indexedPaths(repoRoot: string, paths: readonly string[]): Set<string> {
  if (paths.length === 0) return new Set();
  return new Set(
    gitOutput(repoRoot, ["ls-files", "--full-name", "-z", "--", ...literalPathspecs(paths)])
      .split("\0")
      .filter(Boolean),
  );
}

/**
 * Drop the untracked run logs from repo-relative commit targets that a caller names itself instead
 * of taking them from `worktreeStatusPaths`. Use the result for `git commit -- <paths>` as well as
 * for staging: `git add` rejects an ignored path and `git commit` rejects an untracked one, and
 * either failure would hide the error that the commit was to record.
 */
export function withoutUntrackedRunLogs(repoRoot: string, paths: readonly string[]): string[] {
  const tracked = indexedPaths(repoRoot, paths.filter(isRunLogPath));
  return paths.filter((path) => !isRunLogPath(path) || tracked.has(path));
}

export function selectStageablePaths(repoRoot: string, paths: readonly string[]): string[] {
  if (paths.length === 0) return [];
  const indexed = indexedPaths(repoRoot, paths);
  const existsInWorktree = (path: string): boolean =>
    lstatSync(resolve(repoRoot, path), { throwIfNoEntry: false }) !== undefined;
  return paths.filter((path) => indexed.has(path) || existsInWorktree(path));
}

/**
 * Stage the commit targets. Untracked run logs are left out, as in `worktreeStatusPaths`;
 * `includeRunLogs` is for product repositories, where a path of that form is a deliverable.
 */
export function stageCommitTargets(
  repoRoot: string,
  paths: readonly string[],
  options: { includeRunLogs?: boolean } = {},
): void {
  const stageable = selectStageablePaths(
    repoRoot,
    options.includeRunLogs ? paths : withoutUntrackedRunLogs(repoRoot, paths),
  );
  if (stageable.length === 0) return;
  gitOutput(repoRoot, ["add", "-A", "--", ...literalPathspecs(stageable)]);
}

/** Run logs that `git add --all` newly added to the index (already tracked logs are not listed). */
export function newlyStagedRunLogs(
  repoRoot: string,
  environment?: Readonly<Record<string, string>>,
): string[] {
  const args = ["diff", "--cached", "--no-renames", "--diff-filter=A", "--name-only", "-z", "HEAD"];
  const result = gitResult(repoRoot, args, undefined, environment);
  if (result.status !== 0 || result.error) throw new Error(formatGitResultFailure(args, result));
  return String(result.stdout).split("\0").filter(isRunLogPath);
}

// 呼び出し元が stage した対象だけを戻し、作業ツリーと無関係な staged 変更は保持する。
export function unstageCommitTargets(repoRoot: string, paths: readonly string[]): void {
  const unique = [...new Set(paths)];
  if (unique.length === 0) return;
  gitOutput(repoRoot, ["reset", "--quiet", "--", ...literalPathspecs(unique)]);
}

// `git commit -- <pathspec>`（--only）は一時 index で commit する。pre-commit hook の整形と
// `git add`（lefthook の stage_fixed）は一時 index にだけ入り、本来の index には hook 前の内容が
// 残る。HEAD と作業ツリーは整形後で一致するのに、index だけが整形前を staged として持ち、次の統合を
// stagedMergeBlocker で止める（PJR-Y3XS）。commit 対象のうち作業ツリーが HEAD と一致するパスだけを
// HEAD へ戻す。作業ツリーが HEAD と異なるパスは、利用者の作業の可能性があるため触らない。
// 戻したパス（リポジトリルート起点）を返す。
export function restoreIndexAfterPathspecCommit(
  cwd: string,
  pathspecs: readonly string[],
  globals: readonly string[] = [],
): string[] {
  if (pathspecs.length === 0) return [];
  const zeroSeparated = (output: string): string[] => output.split("\0").filter(Boolean);
  const staged = zeroSeparated(
    gitOutput(cwd, [
      ...globals,
      "diff",
      "--cached",
      "--no-renames",
      "--no-relative",
      "--name-only",
      "-z",
      "--",
      ...pathspecs,
    ]),
  );
  if (staged.length === 0) return [];
  const topLiteral = (path: string): string => `:(top,literal)${path}`;
  const differsFromHead = new Set(
    zeroSeparated(
      gitOutput(cwd, [
        ...globals,
        "diff",
        "--no-renames",
        "--no-relative",
        "--name-only",
        "-z",
        "HEAD",
        "--",
        ...staged.map(topLiteral),
      ]),
    ),
  );
  const restorable = staged.filter((path) => !differsFromHead.has(path));
  if (restorable.length === 0) return [];
  gitOutput(cwd, [...globals, "reset", "--quiet", "--", ...restorable.map(topLiteral)]);
  return restorable;
}

// A non-fast-forward merge requires a clean index even when staged paths do not overlap the
// incoming diff. Never reset or commit another operation's staged work on its behalf.
export function stagedMergeBlocker(repoRoot: string): string | undefined {
  const paths = gitOutput(repoRoot, ["diff", "--cached", "--no-renames", "--name-only", "-z"])
    .split("\0")
    .filter(Boolean);
  if (paths.length === 0) return undefined;
  return (
    `Staged changes in integration target ${repoRoot}: ${paths.join(", ")}. ` +
    `Commit them, or run git restore --staged -- <path> for each listed path in that worktree ` +
    `(file contents are preserved), then retry integration.`
  );
}
