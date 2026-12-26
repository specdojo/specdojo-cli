import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadState, pushRegisterBranchForProject } from "../../../src/register/branch-push.js";
import {
  refreshBranch,
  refreshSyncBranchForProject,
} from "../../../src/register/branch-refresh.js";
import {
  acquireRoutineLease,
  prepareRoutineBranch,
  resolveRoutineSync,
} from "../../../src/routine/sync.js";
import {
  inRegisterBranch,
  pushRegisterBranch,
  resolveRegisterBranchTarget,
  type RegisterBranchTarget,
} from "../../../src/shared/register-branch.js";
import {
  AS_ME,
  commitAll,
  git,
  PROJECT,
  REGISTER,
  writeProjectConfig,
} from "../../helpers/register-requests-fixture.js";

const BRANCH = `project/${PROJECT}/sync/register`;
const ROUTINE = `project/${PROJECT}/sync/routine`;
const STOPPED = new RegExp(
  `上限の 3 秒で止めました.*projects\\.${PROJECT}\\.sync\\.fetch_timeout_seconds`,
  "su",
);

// PJR-9S0T: 専用ブランチへ書く側の通信も、認証の入力を待たず、時間の上限で必ず終わる。
describe.skipIf(process.platform === "win32")("sync branch writers without a terminal", () => {
  const originalCwd = process.cwd();
  let parent: string;
  let repo: string;
  let remote: string;
  let target: RegisterBranchTarget;

  beforeEach(() => {
    parent = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-push-unattended-")));
    repo = join(parent, "repo");
    remote = join(parent, "remote.git");
    mkdirSync(repo);
    git(parent, ["init", "-q", "--bare", "-b", "main", remote]);
    git(repo, ["init", "-q", "-b", "main"]);
    writeProjectConfig(repo, { sync: { enabled: true } });
    mkdirSync(join(repo, REGISTER), { recursive: true });
    writeFileSync(join(repo, REGISTER, ".keep"), "");
    commitAll(repo, AS_ME);
    git(repo, ["remote", "add", "origin", remote]);
    git(repo, ["push", "-q", "origin", "main", `main:${BRANCH}`, `main:${ROUTINE}`]);
    process.chdir(repo);
    target = resolveRegisterBranchTarget(PROJECT, repo)!;
    // 開発者の端末から流しても、端末の無い実行として動かす。
    vi.stubEnv("CI", "true");
  });

  afterEach(() => {
    process.chdir(originalCwd);
    vi.unstubAllEnvs();
    rmSync(parent, { recursive: true, force: true });
  });

  function script(name: string, body: string): string {
    const path = join(parent, name);
    writeFileSync(path, `#!/bin/sh\n${body}\n`);
    chmodSync(path, 0o755);
    return path;
  }

  /** 応答しないリモート。直す前は 20 秒で終わり、上限の文が出ない。 */
  const hang = (): string => script("hang", "exec sleep 20");
  const limited = (): RegisterBranchTarget => ({ ...target, fetchTimeoutSeconds: 3 });
  const remoteHas = (name: string): boolean =>
    git(remote, ["ls-tree", "-r", "--name-only", BRANCH]).includes(`${REGISTER}/${name}`);

  function commitRecord(worktree: string, name: string): string {
    writeFileSync(join(worktree, REGISTER, name), `${name}\n`);
    git(worktree, ["add", REGISTER]);
    git(worktree, ["commit", "-qm", `test: ${name}`]);
    return git(worktree, ["rev-parse", "HEAD"]);
  }

  async function record(name: string, using: RegisterBranchTarget = target): Promise<string> {
    let commit = "";
    await inRegisterBranch(target, async (worktree) => {
      commit = commitRecord(worktree, name);
      pushRegisterBranch(using, worktree);
    });
    return commit;
  }

  function expectNoLock(): void {
    expect(existsSync(join(repo, ".git/specdojo/register/lock/slot-1"))).toBe(false);
  }

  it.each([
    ["bookkeeping", () => record("a.md")],
    ["branch-push", () => pushRegisterBranchForProject(PROJECT, "UTC")],
    ["branch-refresh", () => refreshSyncBranchForProject(PROJECT, "UTC")],
    [
      "routine branch",
      async () => {
        const result = await prepareRoutineBranch(resolveRoutineSync(PROJECT)!);
        if (!result.ok) throw new Error(result.reason);
      },
    ],
    [
      "routine lease",
      async () => {
        const result = acquireRoutineLease(resolveRoutineSync(PROJECT)!, {
          routineId: "rtn-a",
          slot: "2026-12-25T00:00:00Z",
          ttlMs: 60_000,
        });
        if (result.kind === "unavailable") throw new Error(result.reason);
      },
    ],
  ])("asks nothing over SSH, and tells that authentication is needed (%s)", async (_name, run) => {
    const log = join(parent, "ssh.log");
    const ssh = script(
      "ssh",
      `echo "prompt=$GIT_TERMINAL_PROMPT $*" >> "${log}"\n` +
        `echo "git@example.invalid: Permission denied (publickey)." >&2\nexit 255`,
    );
    vi.stubEnv("GIT_SSH_COMMAND", `${ssh} -F none`);
    git(repo, ["remote", "set-url", "origin", "ssh://git@example.invalid/repo.git"]);

    await expect(run()).rejects.toThrow(/認証が必要.*端末がありません/su);
    for (const call of readFileSync(log, "utf8").trim().split("\n")) {
      expect(call).toContain("prompt=0 -F none -oBatchMode=yes");
    }
    expectNoLock();
  });

  // 言語は設定から読む。原因の案内に続く復旧の案内も、同じ言語で出る（PJR-F74R）。
  it.each([
    {
      locale: "ja",
      stopped: "git push を、上限の 3 秒で止めました",
      unknown: "届いていることも、届いていないこともあります",
      kept: "登録簿の記帳はローカルに残っています",
    },
    {
      locale: "en",
      stopped: "git push with origin was stopped after 3s",
      unknown: "may or may not have reached",
      kept: "Register bookkeeping is preserved locally",
    },
  ])("writes the whole guidance in output_locale ($locale)", async ({ locale, ...expected }) => {
    const path = join(repo, ".specdojo/specdojo.config.json");
    const config = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
    writeFileSync(path, JSON.stringify({ ...config, output_locale: locale }));
    target = resolveRegisterBranchTarget(PROJECT, repo)!;
    git(repo, ["config", "remote.origin.receivepack", hang()]);
    const error = String(await record("a.md", limited()).catch((reason: unknown) => reason));
    for (const text of Object.values(expected)) expect(error).toContain(text);
    expect(error).toContain(`projects.${PROJECT}.sync.fetch_timeout_seconds`);
    expect(error).toContain(`specdojo register branch-push --project ${PROJECT} --sync register`);
  });

  it("keeps the commit of a push stopped at the limit, and sends it with branch-push", async () => {
    git(repo, ["config", "remote.origin.receivepack", hang()]);
    const error = await record("a.md", limited()).catch((reason: unknown) => reason);
    expect(String(error)).toMatch(STOPPED);
    expect(String(error)).toContain("届いていることも、届いていないこともあります");
    expect(String(error)).toContain("ローカルに残っています");
    expect(remoteHas("a.md")).toBe(false);
    const kept = git(repo, ["rev-parse", BRANCH]);
    expect(git(repo, ["show", `${kept}:${REGISTER}/a.md`])).toBe("a.md");
    expectNoLock();

    git(repo, ["config", "--unset", "remote.origin.receivepack"]);
    // 届いていない記帳を、別の記帳が黙って公開することはない。手元の commit も失わない。
    await expect(record("b.md")).rejects.toThrow("previous register sync failed");
    expect(git(repo, ["rev-parse", BRANCH])).toBe(kept);

    await pushRegisterBranchForProject(PROJECT, "UTC");
    expect(git(remote, ["rev-parse", BRANCH])).toBe(kept);
    await record("b.md");
    expect(remoteHas("b.md")).toBe(true);
  });

  it("goes on with the next bookkeeping when the stopped push had reached the remote", async () => {
    git(repo, [
      "config",
      "remote.origin.receivepack",
      script("late", `git receive-pack "$@"\nexec sleep 20`),
    ]);
    await expect(record("a.md", limited())).rejects.toThrow(STOPPED);
    expect(remoteHas("a.md")).toBe(true);
    git(repo, ["config", "--unset", "remote.origin.receivepack"]);

    await record("b.md");
    expect(git(remote, ["log", "--format=%s", `main..${BRANCH}`])).toBe("test: b.md\ntest: a.md");
  });

  it("tells that the commit is kept when the fetch after a rejected push is stopped", async () => {
    const peer = join(parent, "peer");
    git(parent, ["clone", "-q", "--branch", BRANCH, remote, peer]);
    const error = await inRegisterBranch(target, async (worktree) => {
      commitRecord(worktree, "a.md");
      commitRecord(peer, "peer.md");
      git(peer, ["push", "-q", "origin", BRANCH]);
      git(repo, ["config", "remote.origin.uploadpack", hang()]);
      pushRegisterBranch(limited(), worktree);
    }).catch((reason: unknown) => reason);
    expect(String(error)).toMatch(STOPPED);
    expect(String(error)).toContain("ローカルに残っています");

    git(repo, ["config", "--unset", "remote.origin.uploadpack"]);
    await pushRegisterBranchForProject(PROJECT, "UTC");
    expect(remoteHas("a.md")).toBe(true);
    expect(remoteHas("peer.md")).toBe(true);
  });

  it("removes only the intake merge when the push of branch-refresh is stopped", async () => {
    const kept = await record("a.md");
    git(repo, ["commit", "-q", "--allow-empty", "-m", "test: develop moves on"]);
    git(repo, ["push", "-q", "origin", "main"]);
    git(repo, ["config", "remote.origin.receivepack", hang()]);
    const state = loadState(PROJECT, "UTC", "register");
    expect(() => refreshBranch({ ...state, target: limited() })).toThrow(STOPPED);
    expect(git(repo, ["rev-parse", BRANCH])).toBe(kept);

    git(repo, ["config", "--unset", "remote.origin.receivepack"]);
    await refreshSyncBranchForProject(PROJECT, "UTC");
    expect(git(remote, ["merge-base", "main", BRANCH])).toBe(git(repo, ["rev-parse", "main"]));
  });

  it("does not run an occurrence whose lease push is stopped, and leaves no mark", () => {
    const sync = resolveRoutineSync(PROJECT)!;
    const lease = { routineId: "rtn-a", slot: "2026-12-25T00:00:00Z", ttlMs: 60_000 };
    git(repo, ["config", "remote.origin.receivepack", hang()]);
    const stopped = acquireRoutineLease(
      { ...sync, target: { ...sync.target, fetchTimeoutSeconds: 3 } },
      lease,
    );
    expect(stopped).toMatchObject({
      kind: "unavailable",
      reason: expect.stringMatching(STOPPED) as string,
    });
    expect(git(repo, ["rev-parse", ROUTINE])).toBe(git(remote, ["rev-parse", ROUTINE]));

    git(repo, ["config", "--unset", "remote.origin.receivepack"]);
    expect(acquireRoutineLease(sync, lease).kind).toBe("acquired");
  });
});
