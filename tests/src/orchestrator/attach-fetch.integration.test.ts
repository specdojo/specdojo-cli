import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRegisterChangesMonitor } from "../../../src/orchestrator/attach.js";
import { createRegisterFetcher, fetchEnvironment } from "../../../src/orchestrator/attach-fetch.js";
import type { RegisterRequestsResult } from "../../../src/register/requests.js";
import {
  inRegisterBranch,
  resolveRegisterBranchTarget,
} from "../../../src/shared/register-branch.js";
import { loadConfig } from "../../../src/shared/specdojo-config.js";
import {
  AS_ME,
  AS_OTHER,
  commitAll,
  event,
  git,
  MY_EMAIL,
  OTHER_EMAIL,
  PROJECT,
  writeItem,
  writeProjectConfig,
} from "../../helpers/register-requests-fixture.js";

const BRANCH = `project/${PROJECT}/sync/register`;
const TRACKING = `refs/remotes/origin/${BRANCH}`;

// PJR-B9YG: attach の監視は、register の専用ブランチのリモート追跡の ref だけを更新する。
describe("orchestrator attach register fetch (PJR-B9YG)", () => {
  const originalCwd = process.cwd();
  let parent: string;
  let repo: string;
  let remote: string;
  let colleague: string;

  beforeEach(() => {
    parent = mkdtempSync(join(tmpdir(), "specdojo-attach-fetch-"));
    const globalConfig = join(parent, "gitconfig");
    writeFileSync(globalConfig, "");
    vi.stubEnv("GIT_CONFIG_GLOBAL", globalConfig);
    vi.stubEnv("GIT_CONFIG_NOSYSTEM", "1");
    repo = join(parent, "repo");
    remote = join(parent, "remote.git");
    colleague = join(parent, "colleague");
    mkdirSync(repo);
    git(parent, ["init", "-q", "--bare", "-b", "main", remote]);
    git(repo, ["init", "-q", "-b", "main"]);
    git(repo, ["config", "user.email", MY_EMAIL]);
    writeProjectConfig(repo, { sync: { enabled: true } });
    writeItem(repo, "PJR-AAA1", [event("add")]);
    commitAll(repo, AS_ME);
    git(repo, ["remote", "add", "origin", remote]);
    git(repo, ["branch", BRANCH]);
    git(repo, ["push", "-q", "origin", "main", BRANCH]);
    git(parent, ["clone", "-q", "-b", BRANCH, remote, colleague]);
    process.chdir(repo);
    vi.spyOn(process.stdout, "write").mockReturnValue(true);
  });

  afterEach(() => {
    process.chdir(originalCwd);
    rmSync(parent, { recursive: true, force: true });
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  function colleagueAdds(id: string): string {
    writeItem(colleague, id, [event("add")]);
    commitAll(colleague, AS_OTHER);
    git(colleague, ["push", "-q", "origin", BRANCH]);
    return git(colleague, ["rev-parse", "HEAD"]);
  }

  function fetcher(timeoutMs?: number) {
    const { config } = loadConfig(repo);
    const created = createRegisterFetcher(repo, config!, PROJECT, timeoutMs);
    if (!created) throw new Error("no register branch to fetch");
    return created;
  }

  const tracked = (): string => git(repo, ["rev-parse", TRACKING]);

  it("brings an item added by another person, and changes only the remote-tracking ref", async () => {
    const monitor = createRegisterChangesMonitor(PROJECT, "requests");
    await monitor.check();
    // 専用ブランチのほかに、リモートで進んだブランチとタグがあっても取らない。
    const tip = colleagueAdds("PJR-PE01");
    git(colleague, ["push", "-q", "origin", `${BRANCH}:refs/heads/main`]);
    git(colleague, ["tag", "v9"]);
    git(colleague, ["push", "-q", "origin", "v9"]);
    const fetchHead = join(repo, ".git/FETCH_HEAD");
    writeFileSync(fetchHead, "sentinel\n");
    writeFileSync(join(repo, "draft.txt"), "draft\n");
    const state = (): string[] => [
      git(repo, ["status", "--porcelain"]),
      git(repo, ["symbolic-ref", "HEAD"]),
      readFileSync(fetchHead, "utf8"),
      ...git(repo, ["for-each-ref", "--format=%(refname) %(objectname)"])
        .split("\n")
        .filter((line) => !line.startsWith(`${TRACKING} `)),
    ];
    const before = state();

    expect(await fetcher().fetch()).toBeUndefined();
    expect(tracked()).toBe(tip);
    expect(state()).toEqual(before);

    const result = (await monitor.check()) as RegisterRequestsResult;
    expect(result.requests).toMatchObject([{ id: "PJR-PE01", sources: ["other-author"] }]);
    expect(JSON.stringify(result)).not.toContain(OTHER_EMAIL);
    // 進んでいなければ何もしない。
    expect(await fetcher().fetch()).toBeUndefined();
    expect(tracked()).toBe(tip);
  }, 60_000);

  it("creates the remote-tracking ref when there is none yet", async () => {
    git(repo, ["update-ref", "-d", TRACKING]);
    const tip = colleagueAdds("PJR-PE01");
    expect(await fetcher().fetch()).toBeUndefined();
    expect(tracked()).toBe(tip);
  }, 60_000);

  it("does not touch the remote when sync is disabled", () => {
    writeProjectConfig(repo);
    const { config } = loadConfig(repo);
    expect(createRegisterFetcher(repo, config!, PROJECT)).toBeUndefined();
  });

  it("fetches the branch of the legacy register_sync", async () => {
    writeProjectConfig(repo, { register_sync: { enabled: true, branch: BRANCH } });
    const tip = colleagueAdds("PJR-PE01");
    expect(await fetcher().fetch()).toBeUndefined();
    expect(tracked()).toBe(tip);
  }, 60_000);

  it("announces a failure once while it keeps failing, without the remote URL", async () => {
    const target = fetcher();
    const away = join(parent, "away.git");
    renameSync(remote, away);
    const notice = await target.fetch();
    expect(notice).toContain("could not fetch the register branch (prj-0001: git ls-remote exit");
    expect(notice).not.toContain("\n");
    expect(notice).not.toContain(remote);
    expect(await target.fetch()).toBeUndefined();
    renameSync(away, remote);
    const tip = colleagueAdds("PJR-PE01");
    expect(await target.fetch()).toBeUndefined();
    expect(tracked()).toBe(tip);
    renameSync(remote, away);
    expect(await target.fetch()).toContain("could not fetch");
  }, 60_000);

  it.skipIf(process.platform === "win32")(
    "gives up at the time limit, and stops at once on close",
    async () => {
      git(repo, ["config", "remote.origin.uploadpack", "sleep 60; git-upload-pack"]);
      const started = performance.now();
      expect(await fetcher(500).fetch()).toContain("prj-0001: timed out");
      expect(performance.now() - started).toBeLessThan(20_000);

      const target = fetcher();
      const pending = target.fetch();
      setTimeout(() => target.close(), 300);
      expect(await pending).toBeUndefined();
      expect(performance.now() - started).toBeLessThan(30_000);
    },
    60_000,
  );

  it("does not move the ref during bookkeeping, and both succeed when they overlap", async () => {
    const target = resolveRegisterBranchTarget(PROJECT)!;
    const old = tracked();
    let release = (): void => undefined;
    let entered = (): void => undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const inside = new Promise<void>((resolve) => (entered = resolve));
    const bookkeeping = inRegisterBranch(target, async (worktree) => {
      entered();
      await gate;
      return git(worktree, ["rev-parse", "HEAD"]);
    });
    await inside;
    const tip = colleagueAdds("PJR-PE01");
    const fetching = fetcher().fetch();
    // オブジェクトは記帳を待たずに届くが、ref は記帳が終わるまで進まない。
    await vi.waitFor(() => git(repo, ["cat-file", "-e", `${tip}^{commit}`]), { timeout: 20_000 });
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(tracked()).toBe(old);
    release();
    expect(await bookkeeping).toBe(old);
    expect(await fetching).toBeUndefined();
    expect(tracked()).toBe(tip);

    for (const id of ["PJR-PE02", "PJR-PE03", "PJR-PE04"]) {
      const next = colleagueAdds(id);
      const [notice, head] = await Promise.all([
        fetcher().fetch(),
        inRegisterBranch(target, async (worktree) => git(worktree, ["rev-parse", "HEAD"])),
      ]);
      expect(notice).toBeUndefined();
      expect(head).toBe(next);
      expect(tracked()).toBe(next);
    }
    expect(existsSync(join(repo, ".git/specdojo/register/lock/slot-1"))).toBe(false);
  }, 120_000);

  it("never asks for credentials in the terminal", () => {
    expect(fetchEnvironment(repo, {})).toMatchObject({
      GIT_TERMINAL_PROMPT: "0",
      GIT_SSH_COMMAND: "ssh -oBatchMode=yes",
    });
    expect(fetchEnvironment(repo, { GIT_SSH_COMMAND: "ssh -i key" }).GIT_SSH_COMMAND).toBe(
      "ssh -i key -oBatchMode=yes",
    );
    // `ssh` 以外のコマンドには、渡せるか分からないオプションを足さない。
    expect(fetchEnvironment(repo, { GIT_SSH_COMMAND: "plink -batch" }).GIT_SSH_COMMAND).toBe(
      "plink -batch",
    );
    expect(fetchEnvironment(repo, { GIT_SSH: "plink" }).GIT_SSH_COMMAND).toBeUndefined();
    git(repo, ["config", "core.sshCommand", "/usr/bin/ssh -F none"]);
    expect(fetchEnvironment(repo, {}).GIT_SSH_COMMAND).toBe("/usr/bin/ssh -F none -oBatchMode=yes");
  });
});
