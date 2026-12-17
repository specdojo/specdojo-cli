// `orchestrator attach` が、ほかの人の起票に気づくために register の専用ブランチ（`sync`・`register_sync`）
// をリモートから取る（PJR-B9YG）。中継を止めないよう、ネットワークを使う Git は非同期の子プロセスで動かす。
//
// 変えるのはリモート追跡の ref（`refs/remotes/<remote>/<branch>`）だけで、作業ツリー・手元のブランチ・
// `FETCH_HEAD` は変えない。記帳や `branch-merge` の fetch も同じ ref を更新するため、取り込みを 2 つに分ける。
//   1. オブジェクトだけを取る。ref を変えないため、ロックを取らずにネットワークを待てる。
//   2. 記帳と同じロックの中で ref を進める。ネットワークを使わず、すぐ終わる。
import { spawn, type ChildProcess } from "node:child_process";
import { registerChangesTargets } from "../register/changes.js";
import { gitEnvironment, gitResult } from "../shared/git.js";
import {
  resolveRegisterBranchTarget,
  tryInRegisterBranchLocks,
  type RegisterBranchTarget,
} from "../shared/register-branch.js";
import { requireExternalProjectRoot, type SpecDojoConfig } from "../shared/specdojo-config.js";

/** 1 つの project の取り込みの上限（ロックを待つ時間を除く）。 */
export const REGISTER_FETCH_TIMEOUT_MS = 60_000;
/** ロックが空くのを待つ上限。空かなければ、この回は ref を進めずに次の回に任せる。 */
const REGISTER_FETCH_LOCK_WAIT_MS = 30_000;
/** 時間切れの SIGTERM で終わらないときに SIGKILL を送るまでの間。 */
const KILL_GRACE_MS = 2_000;

const USES_PROCESS_GROUP = process.platform !== "win32";

export interface AttachFetcher {
  /** 1 回取り込む。失敗しても投げず、新しく失敗し始めたときだけ案内の 1 行を返す。 */
  fetch(): Promise<string | undefined>;
  /** 途中の取り込みを終わらせる。 */
  close(): void;
}

/**
 * 認証の入力を端末に求めない環境。子は別のセッションで動かすため `/dev/tty` も開けない。SSH の
 * コマンドが `ssh` でないとき（`GIT_SSH`・plink など）は、渡せるオプションが違うため変えない。
 */
export function fetchEnvironment(repoRoot: string, base = gitEnvironment()): NodeJS.ProcessEnv {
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

function killTree(child: ChildProcess, signal: NodeJS.Signals): void {
  try {
    if (USES_PROCESS_GROUP && child.pid !== undefined) process.kill(-child.pid, signal);
    else child.kill(signal);
  } catch {
    // すでに終わっている。
  }
}

/** 失敗の文面には Git の出力を入れない（URL に認証情報が入ることがあるため）。 */
class RegisterFetchError extends Error {}

class GitRunner {
  private readonly running = new Set<ChildProcess>();
  closed = false;

  constructor(
    private readonly repoRoot: string,
    private readonly env: NodeJS.ProcessEnv,
  ) {}

  /** Git を動かし、終了コードと標準出力を返す。時間切れと、起動できないときは投げる。 */
  run(args: string[], timeoutMs: number): Promise<{ status: number | null; stdout: string }> {
    return new Promise((resolve, reject) => {
      if (this.closed) {
        reject(new RegisterFetchError("cancelled"));
        return;
      }
      // 隔離した環境の上に、認証の入力を止める設定（`fetchEnvironment`）を重ねる。
      const child = spawn("git", ["-C", this.repoRoot, ...args], {
        cwd: this.repoRoot,
        env: { ...gitEnvironment(), ...this.env },
        detached: USES_PROCESS_GROUP,
        windowsHide: true,
        stdio: ["ignore", "pipe", "ignore"],
      });
      this.running.add(child);
      const stdout: Buffer[] = [];
      child.stdout.on("data", (chunk: Buffer) => stdout.push(chunk));
      let killTimer: ReturnType<typeof setTimeout> | undefined;
      const timer = setTimeout(
        () => {
          killTree(child, "SIGTERM");
          killTimer = setTimeout(() => killTree(child, "SIGKILL"), KILL_GRACE_MS);
          reject(new RegisterFetchError("timed out"));
        },
        Math.max(0, timeoutMs),
      );
      const finish = (): void => {
        clearTimeout(timer);
        clearTimeout(killTimer);
        this.running.delete(child);
      };
      child.on("error", () => {
        finish();
        reject(new RegisterFetchError("could not run git"));
      });
      child.on("close", (status) => {
        finish();
        resolve({ status, stdout: Buffer.concat(stdout).toString("utf8").trim() });
      });
    });
  }

  close(): void {
    this.closed = true;
    for (const child of this.running) killTree(child, "SIGTERM");
  }
}

/** 1 つの専用ブランチのリモート追跡の ref を、リモートの先端まで進める。失敗したら投げる。 */
async function fetchRegisterBranch(
  target: RegisterBranchTarget,
  git: GitRunner,
  timeoutMs: number,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  const run = (args: string[]) => git.run(args, deadline - Date.now());
  const branchRef = `refs/heads/${target.branch}`;
  const trackingRef = `refs/remotes/${target.remote}/${target.branch}`;
  const trackedCommit = async (): Promise<string> =>
    (await run(["rev-parse", "--verify", "--quiet", trackingRef])).stdout;

  const remote = await run(["ls-remote", "--", target.remote, branchRef]);
  if (remote.status !== 0) throw new RegisterFetchError(`git ls-remote exit ${remote.status}`);
  const tip = remote.stdout
    .split(/\r?\n/u)
    .map((line) => line.split("\t"))
    .find(([, ref]) => ref === branchRef)?.[0];
  // まだ公開していないブランチは、取るものが無いだけで失敗ではない。
  if (!tip || tip === (await trackedCommit())) return;

  // 空の `--refmap=` は、設定の refspec による追跡の ref の更新を止める。
  const fetched = await run([
    "-c",
    "fetch.writeCommitGraph=false",
    "fetch",
    "--quiet",
    "--no-tags",
    "--no-prune",
    "--no-recurse-submodules",
    "--no-write-fetch-head",
    "--no-auto-maintenance",
    "--refmap=",
    "--",
    target.remote,
    branchRef,
  ]);
  if (fetched.status !== 0) throw new RegisterFetchError(`git fetch exit ${fetched.status}`);

  await tryInRegisterBranchLocks(
    target,
    REGISTER_FETCH_LOCK_WAIT_MS,
    async () => {
      const update = (args: string[]) => git.run(args, KILL_GRACE_MS * 5);
      const current = (await update(["rev-parse", "--verify", "--quiet", trackingRef])).stdout;
      if (current === tip) return;
      // 待つ間に記帳が先へ進めていれば、戻さない。
      if (current && (await update(["merge-base", "--is-ancestor", tip, current])).status === 0) {
        return;
      }
      const updated = await update([
        "update-ref",
        "-m",
        "specdojo orchestrator attach: fetch",
        trackingRef,
        tip,
        current || "0".repeat(tip.length),
      ]);
      if (updated.status !== 0) {
        throw new RegisterFetchError(`git update-ref exit ${updated.status}`);
      }
    },
    () => git.closed,
  );
}

type FetchEntry = { label: string } & (
  { target: RegisterBranchTarget; git: GitRunner } | { reason: string }
);

function fetchEntries(rootDir: string, config: SpecDojoConfig, projectId: string): FetchEntry[] {
  return registerChangesTargets(rootDir, config, projectId).flatMap((managed): FetchEntry[] => {
    const { label } = managed;
    try {
      const repoRoot =
        managed.kind === "external"
          ? requireExternalProjectRoot(rootDir, label, config.external_projects![label])
          : managed.repoRoot;
      const target = resolveRegisterBranchTarget(managed.projectId, repoRoot);
      return target
        ? [{ label, target, git: new GitRunner(repoRoot, fetchEnvironment(repoRoot)) }]
        : [];
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return [{ label, reason: message.split(/\r?\n/u)[0] }];
    }
  });
}

/**
 * 監視する project の register の専用ブランチを取る部品を作る。`sync` が有効な project が無ければ
 * undefined（リモートに触れない）。
 */
export function createRegisterFetcher(
  rootDir: string,
  config: SpecDojoConfig,
  projectId: string,
  timeoutMs: number = REGISTER_FETCH_TIMEOUT_MS,
): AttachFetcher | undefined {
  const entries = fetchEntries(rootDir, config, projectId);
  if (entries.length === 0) return undefined;
  const failing = new Set<string>();
  let closed = false;

  const fetchOne = async (entry: FetchEntry): Promise<string | undefined> => {
    if ("reason" in entry) return entry.reason;
    try {
      await fetchRegisterBranch(entry.target, entry.git, timeoutMs);
      return undefined;
    } catch (error) {
      return error instanceof RegisterFetchError ? error.message : "could not update the ref";
    }
  };
  return {
    fetch: async () => {
      const outcomes = await Promise.all(
        entries.map(async (entry) => ({ label: entry.label, reason: await fetchOne(entry) })),
      );
      if (closed) return undefined;
      const started = outcomes.filter(({ label, reason }) => reason && !failing.has(label));
      failing.clear();
      for (const { label, reason } of outcomes) if (reason) failing.add(label);
      if (started.length === 0) return undefined;
      const detail = started.map(({ label, reason }) => `${label}: ${reason}`).join("; ");
      return (
        `could not fetch the register branch (${detail}); notices continue with what is already ` +
        "fetched, and the fetch is retried without another message"
      );
    },
    close: () => {
      closed = true;
      for (const entry of entries) if ("git" in entry) entry.git.close();
    },
  };
}
