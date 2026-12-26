import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  resolveRegisterBranchTarget,
  type RegisterBranchTarget,
} from "../../../src/shared/register-branch.js";
import { fetchSyncBranch } from "../../../src/shared/register-merge.js";
import {
  AS_ME,
  commitAll,
  event,
  git,
  PROJECT,
  writeItem,
  writeProjectConfig,
} from "../../helpers/register-requests-fixture.js";

const BRANCH = `project/${PROJECT}/sync/register`;

/** 終わったプロセス（init が回収する前のゾンビを含む）なら true。 */
function hasEnded(pid: number): boolean {
  const state = spawnSync("ps", ["-o", "stat=", "-p", String(pid)], { encoding: "utf8" });
  return state.stdout.trim() === "" || state.stdout.trim().startsWith("Z");
}

// PJR-APTB: 端末の無い実行の取り込みは、認証の入力を待たず、時間の上限で必ず終わる。
describe.skipIf(process.platform === "win32")("fetchSyncBranch without a terminal", () => {
  let parent: string;
  let repo: string;
  let target: RegisterBranchTarget;

  beforeEach(() => {
    parent = mkdtempSync(join(tmpdir(), "specdojo-fetch-unattended-"));
    repo = join(parent, "repo");
    const remote = join(parent, "remote.git");
    mkdirSync(repo);
    git(parent, ["init", "-q", "--bare", "-b", "main", remote]);
    git(repo, ["init", "-q", "-b", "main"]);
    writeProjectConfig(repo, { sync: { enabled: true } });
    writeItem(repo, "PJR-AAA1", [event("add")]);
    commitAll(repo, AS_ME);
    git(repo, ["remote", "add", "origin", remote]);
    git(repo, ["branch", BRANCH]);
    git(repo, ["push", "-q", "origin", "main", BRANCH]);
    target = resolveRegisterBranchTarget(PROJECT, repo)!;
    // 開発者の端末から流しても、端末の無い実行として動かす。
    vi.stubEnv("CI", "true");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(parent, { recursive: true, force: true });
  });

  function script(name: string, body: string): string {
    const path = join(parent, name);
    writeFileSync(path, `#!/bin/sh\n${body}\n`);
    chmodSync(path, 0o755);
    return path;
  }

  const lockSlot = (): string => join(repo, ".git/specdojo/register/lock/slot-1");

  it("asks nothing over SSH, and tells that authentication is needed", () => {
    const log = join(parent, "ssh.log");
    const ssh = script(
      "ssh",
      `echo "prompt=$GIT_TERMINAL_PROMPT $*" >> "${log}"\n` +
        `echo "git@example.invalid: Permission denied (publickey)." >&2\nexit 255`,
    );
    vi.stubEnv("GIT_SSH_COMMAND", `${ssh} -F none`);
    git(repo, ["remote", "set-url", "origin", "ssh://git@example.invalid/repo.git"]);

    expect(() => fetchSyncBranch(target)).toThrow(/認証が必要.*端末がありません/su);
    const calls = readFileSync(log, "utf8");
    expect(calls).toContain("prompt=0 -F none -oBatchMode=yes");
    expect(existsSync(lockSlot())).toBe(false);
  });

  it("stops at the time limit without leaving a process or a lock", () => {
    const pidFile = join(parent, "pid");
    // SIGTERM を無視する子でも残さない。
    const hang = script(
      "hang",
      `trap '' TERM\necho $$ > "${pidFile}"\ni=0\nwhile [ $i -lt 20 ]; do sleep 1; i=$((i+1)); done`,
    );
    git(repo, ["config", "remote.origin.uploadpack", hang]);
    const started = performance.now();

    expect(() => fetchSyncBranch({ ...target, fetchTimeoutSeconds: 1 })).toThrow(
      new RegExp(
        `上限の 1 秒で止めました.*projects\\.${PROJECT}\\.sync\\.fetch_timeout_seconds`,
        "su",
      ),
    );
    expect(performance.now() - started).toBeLessThan(15_000);
    expect(hasEnded(Number(readFileSync(pidFile, "utf8")))).toBe(true);
    expect(existsSync(lockSlot())).toBe(false);
    expect(existsSync(join(repo, ".git/refs/specdojo/register-intake.lock"))).toBe(false);

    git(repo, ["config", "--unset", "remote.origin.uploadpack"]);
    expect(fetchSyncBranch(target)).toBe(git(repo, ["rev-parse", BRANCH]));
  });
});
