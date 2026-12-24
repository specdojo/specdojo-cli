// 同期用のブランチの取り込みと記帳で、リモートと通信する Git を動かす（PJR-APTB・PJR-9S0T）。
// 端末の無い実行では認証の入力を求めず、どの実行でも時間の上限で止める。
import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import { closeSync, openSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  formatGitResultFailure,
  GIT_OUTPUT_MAX_BUFFER,
  gitEnvironment,
  gitResult,
  gitRetryNotice,
  runGitWithTransientRetry,
} from "./git.js";

/** 時間切れの SIGTERM で終わらないときに SIGKILL を送るまでの間。 */
const KILL_GRACE_MS = 2_000;
/** 時間の上限で止めたことを表す監視役の終了コード。git 自身は使わない。 */
const TIMED_OUT_STATUS = 124;

/**
 * 認証の入力を端末に求めない環境。SSH のコマンドが `ssh` でないとき（`GIT_SSH`・plink など）は、
 * 渡せるオプションが違うため変えない。
 */
export function nonInteractiveGitEnvironment(
  repoRoot: string,
  base = gitEnvironment(),
): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    ...base,
    GIT_TERMINAL_PROMPT: "0",
    GCM_INTERACTIVE: "never",
    SSH_ASKPASS_REQUIRE: "never",
  };
  let ssh = env.GIT_SSH_COMMAND?.trim();
  if (!ssh) {
    const configured = gitResult(repoRoot, ["config", "--get", "core.sshCommand"]);
    if (configured.status === 0) ssh = String(configured.stdout ?? "").trim();
  }
  if (!ssh && !env.GIT_SSH) ssh = "ssh";
  const program = /^(?:"([^"]+)"|'([^']+)'|(\S+))/u.exec(ssh ?? "");
  const name = (program?.[1] ?? program?.[2] ?? program?.[3] ?? "").split(/[\\/]/u).at(-1);
  if (name && /^ssh(?:\.exe)?$/iu.test(name)) env.GIT_SSH_COMMAND = `${ssh} -oBatchMode=yes`;
  return env;
}

/**
 * プロセスのグループが端末の前面（foreground）なら true。`stat` は `/proc/<pid>/stat` の形。
 * 名前の欄は空白や括弧を含みうるため、最後の `)` の後ろ（state ppid pgrp session tty tpgid）を読む。
 */
export function isForegroundStat(stat: string): boolean {
  const fields = stat.slice(stat.lastIndexOf(")") + 1).trim();
  const [, , group, , , foreground] = fields.split(/\s+/u);
  return group !== undefined && group === foreground;
}

/**
 * 人が認証を入力できる端末があるか。Git と ssh は標準入力ではなく `/dev/tty` から読むため、
 * `isTTY` では決めない（`echo x | specdojo ...` でも入力でき、`specdojo ... &` では読むと止まる）。
 */
export function canPromptOnTerminal(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.CI && env.CI !== "false" && env.CI !== "0") return false;
  if (process.platform === "win32") return Boolean(process.stdin.isTTY);
  try {
    closeSync(openSync("/dev/tty", "r+"));
  } catch {
    return false;
  }
  try {
    return isForegroundStat(readFileSync("/proc/self/stat", "utf8"));
  } catch {
    // `/proc` の無い環境（macOS など）。
  }
  const ps = spawnSync("ps", ["-o", "pgid=,tpgid=", "-p", String(process.pid)], {
    encoding: "utf8",
  });
  const [group, foreground] = (ps.stdout ?? "").trim().split(/\s+/u);
  return ps.status === 0 && foreground ? group === foreground : Boolean(process.stdin.isTTY);
}

/**
 * git を起動して時間を計る監視役。spawnSync の `timeout` は git だけを止め、git が起動した ssh などを
 * 残すため、別のプロセスから子孫ごと止める。`group` では git を新しいセッションで動かし、グループごと
 * 止める。`terminal` では端末から入力できるよう同じグループのまま動かし、止めるときに子孫を数える。
 * 呼び出し元が先に終わったときと、止めるシグナルを受けたときも、同じように後を片づける。
 */
const SUPERVISOR_SCRIPT = String.raw`
const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const { constants } = require("node:os");
const [mode, limitText, graceText, timedOutText, ...args] = process.argv.slice(1);
const windows = process.platform === "win32";
const group = mode === "group" && !windows;
const parent = process.ppid;
const git = spawn("git", args, {
  detached: group,
  windowsHide: true,
  stdio: ["ignore", "inherit", "inherit"],
});
function processTable() {
  try {
    return fs.readdirSync("/proc").filter((name) => /^\d+$/.test(name)).flatMap((name) => {
      try {
        const stat = fs.readFileSync("/proc/" + name + "/stat", "utf8");
        return [[Number(name), Number(stat.slice(stat.lastIndexOf(")") + 1).trim().split(" ")[1])]];
      } catch {
        return [];
      }
    });
  } catch {
    const ps = spawnSync("ps", ["-A", "-o", "pid=,ppid="], { encoding: "utf8" });
    return String(ps.stdout || "").split("\n").map((line) => line.trim().split(/\s+/).map(Number));
  }
}
function withDescendants(root) {
  const table = processTable();
  const found = [root];
  for (let i = 0; i < found.length; i++) {
    for (const [pid, ppid] of table) if (ppid === found[i] && !found.includes(pid)) found.push(pid);
  }
  return found;
}
function send(pid, signal) {
  try {
    process.kill(pid, signal);
    return true;
  } catch {
    return false;
  }
}
let stopping = false;
function stop(status) {
  if (stopping || git.pid === undefined) return;
  stopping = true;
  if (windows) {
    spawnSync("taskkill", ["/pid", String(git.pid), "/T", "/F"], { windowsHide: true });
    process.exit(status);
  }
  const targets = group ? [-git.pid] : withDescendants(git.pid);
  for (const pid of targets) send(pid, "SIGTERM");
  const deadline = Date.now() + Number(graceText);
  const timer = setInterval(() => {
    const alive = targets.filter((pid) => send(pid, 0));
    if (alive.length > 0 && Date.now() < deadline) return;
    clearInterval(timer);
    for (const pid of alive) send(pid, "SIGKILL");
    process.exit(status);
  }, 20);
}
git.on("error", (error) => {
  process.stderr.write("fatal: could not run git: " + error.message + "\n");
  process.exit(127);
});
git.on("exit", (status, signal) => {
  if (!stopping) process.exit(status === null ? 128 + (constants.signals[signal] || 0) : status);
});
setTimeout(() => stop(Number(timedOutText)), Number(limitText));
setInterval(() => {
  if (process.ppid !== parent) stop(129);
}, 1000);
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(signal, () => stop(128 + constants.signals[signal]));
}
`;

// gitResult と同じく LANGUAGE=C で動かすため、英語の文だけを見る。
const AUTHENTICATION_FAILURE =
  /could not read (?:Username|Password)|terminal prompts disabled|Permission denied \(|Host key verification failed|Authentication failed/iu;

export type SyncRemote = {
  /** Git を動かす作業ツリー。 */
  repoRoot: string;
  projectId: string;
  remote: string;
  fetchTimeoutSeconds: number;
};

export type SyncRemoteGitResult = { status: number | null; stdout: string; stderr: string };

/**
 * 同期用のリモートと通信する Git を動かす。時間切れと、端末が無いための認証の失敗では、原因と直し方を
 * `stderr` の先頭に足す。戻った時点で、起動した Git の子孫は残っていない。
 */
export function syncRemoteGitResult(
  target: SyncRemote,
  args: string[],
  interactive: boolean = canPromptOnTerminal(),
): SyncRemoteGitResult {
  const { result, notice } = runSyncRemoteGit(target, args, interactive);
  return {
    status: result.status,
    stdout: result.stdout,
    stderr: notice ? `${notice}\n${result.stderr}` : result.stderr,
  };
}

/** `syncRemoteGitResult` と同じく動かし、標準出力を返す。失敗・時間切れは投げる。 */
export function syncRemoteGitOutput(
  target: SyncRemote,
  args: string[],
  interactive: boolean = canPromptOnTerminal(),
): string {
  const { result, notice } = runSyncRemoteGit(target, args, interactive);
  if (result.status === 0) return result.stdout;
  if (notice && result.status === TIMED_OUT_STATUS) throw new Error(notice);
  const failure = formatGitResultFailure(args, result);
  throw new Error(notice ? `${notice}\n${failure}` : failure);
}

function runSyncRemoteGit(
  target: SyncRemote,
  args: string[],
  interactive: boolean,
): { result: SpawnSyncReturns<string>; notice?: string } {
  const cwd = resolve(target.repoRoot);
  const seconds = target.fetchTimeoutSeconds;
  const env = interactive ? gitEnvironment() : nonInteractiveGitEnvironment(cwd);
  const mode = interactive ? "terminal" : "group";
  const limits = [seconds * 1000, KILL_GRACE_MS, TIMED_OUT_STATUS].map(String);
  const result = runGitWithTransientRetry(
    () =>
      spawnSync(
        process.execPath,
        ["-e", SUPERVISOR_SCRIPT, "--", mode, ...limits, "-C", cwd, ...args],
        {
          cwd,
          encoding: "utf8",
          env: { ...env, LANGUAGE: "C" },
          maxBuffer: GIT_OUTPUT_MAX_BUFFER,
          stdio: ["ignore", "pipe", "pipe"],
          windowsHide: true,
        },
      ),
    gitRetryNotice(cwd, args),
    undefined,
    cwd,
    undefined,
    { args },
  );
  if (result.status === 0) return { result };
  if (result.status === TIMED_OUT_STATUS) {
    const setting = `projects.${target.projectId}.sync.fetch_timeout_seconds`;
    return {
      result,
      notice:
        `git ${args[0]} with ${target.remote} was stopped after ${seconds}s, the limit set by ` +
        `${setting} in .specdojo/specdojo.config.json. Check the connection to the remote; ` +
        `raise the limit if the connection is only slow.` +
        (args[0] === "push"
          ? ` The push may or may not have reached the remote; the next sync checks it.`
          : ""),
    };
  }
  if (!interactive && AUTHENTICATION_FAILURE.test(result.stderr)) {
    return {
      result,
      notice:
        `The remote ${target.remote} needs authentication, and this process has no terminal to ask ` +
        `for it. Set up a Git credential helper, or an SSH key usable without a passphrase prompt ` +
        `(ssh-agent) and a known host key; or run specdojo in the foreground of a terminal.`,
    };
  }
  return { result };
}
