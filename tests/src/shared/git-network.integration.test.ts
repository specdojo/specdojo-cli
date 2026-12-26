import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { gitOutput } from "../../../src/shared/git.js";
import {
  canPromptOnTerminal,
  isForegroundStat,
  syncRemoteGitOutput,
  syncRemoteGitResult,
} from "../../../src/shared/git-network.js";
import type { OutputLocale } from "../../../src/shared/output-locale.js";

describe("terminal detection (PJR-APTB)", () => {
  it("treats CI as having no terminal", () => {
    expect(canPromptOnTerminal({ CI: "true" })).toBe(false);
  });

  it("tells a foreground process group from a background one", () => {
    expect(isForegroundStat("10 (node) S 1 10 5 34816 10 4194304")).toBe(true);
    // `specdojo ... &`: 端末は開けるが、読むと止まる。
    expect(isForegroundStat("10 (a) b (c) S 1 10 5 34816 5 4194304")).toBe(false);
    expect(isForegroundStat("10 (node) S 1 10 10 0 -1 4194304")).toBe(false);
  });
});

describe.skipIf(process.platform === "win32")("Git with a terminal (PJR-APTB)", () => {
  let repo: string;

  beforeEach(() => {
    repo = mkdtempSync(join(tmpdir(), "specdojo-git-network-"));
    gitOutput(repo, ["init", "-q"]);
    gitOutput(repo, ["remote", "add", "origin", "ssh://git@example.invalid/repo.git"]);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(repo, { recursive: true, force: true });
  });

  function useSsh(body: string): void {
    const ssh = join(repo, "ssh");
    writeFileSync(ssh, `#!/bin/sh\n${body}\n`);
    chmodSync(ssh, 0o755);
    vi.stubEnv("GIT_SSH_COMMAND", ssh);
  }

  const remote = (fetchTimeoutSeconds: number, locale: OutputLocale = "en") => ({
    repoRoot: repo,
    projectId: "prj-0001",
    remote: "origin",
    fetchTimeoutSeconds,
    locale,
  });
  const read = (seconds: number, interactive: boolean): string =>
    syncRemoteGitOutput(remote(seconds), ["ls-remote", "origin"], interactive);
  const processGroup = (pid: number | string): string =>
    spawnSync("ps", ["-o", "pgid=", "-p", String(pid)], { encoding: "utf8" }).stdout.trim();

  it("keeps the prompts and the process group, so the user can type", () => {
    const log = join(repo, "log");
    useSsh(`echo "[$GIT_TERMINAL_PROMPT] $* pgid=$(ps -o pgid= -p $$ | tr -d ' ')" > "${log}"
echo "Permission denied (publickey)." >&2\nexit 255`);
    vi.stubEnv("GIT_TERMINAL_PROMPT", undefined);

    expect(() => read(60, true)).toThrow(/^git ls-remote failed: .*Permission denied/u);
    const call = readFileSync(log, "utf8");
    expect(call).toMatch(/^\[\] /u);
    expect(call).not.toContain("BatchMode");
    expect(call).toContain(`pgid=${processGroup(process.pid)}\n`);

    expect(() => read(60, false)).toThrow("needs authentication");
    expect(readFileSync(log, "utf8")).not.toContain(`pgid=${processGroup(process.pid)}\n`);
  });

  it.each<[OutputLocale, string, string]>([
    [
      "ja",
      "リモート origin には認証が必要ですが",
      "origin と通信する git ls-remote を、上限の 1 秒で止めました",
    ],
    [
      "en",
      "The remote origin needs authentication",
      "git ls-remote with origin was stopped after 1s",
    ],
  ])("explains the stop in %s, and leaves the output of Git as it is", (locale, auth, limit) => {
    const run = (seconds: number): string =>
      syncRemoteGitResult(remote(seconds, locale), ["ls-remote", "origin"], false).stderr;
    const detail = "git@example.invalid: Permission denied (publickey).";
    useSsh(`echo "${detail}" >&2\nexit 255`);
    const denied = run(60);
    expect(denied.startsWith(auth)).toBe(true);
    expect(denied).toContain("credential helper");
    expect(denied).toContain("ssh-agent");
    expect(denied).toContain(`\n${detail}\n`);
    expect(denied).toContain("fatal: Could not read from remote repository.");

    useSsh("exec sleep 20");
    const stopped = run(1);
    expect(stopped.startsWith(limit)).toBe(true);
    expect(stopped).toContain("projects.prj-0001.sync.fetch_timeout_seconds");
    expect(stopped).toContain(".specdojo/specdojo.config.json");
  });

  // 疑似端末は util-linux の `script` で作る。引数の形が違う macOS と、無い環境では飛ばす。
  const hasPseudoTerminal =
    process.platform === "linux" && spawnSync("script", ["--version"]).status === 0;
  it.skipIf(!hasPseudoTerminal).each([
    { place: "foreground", expected: "typed=secret batch=no" },
    { place: "background", expected: "typed= batch=yes" },
  ])("reads the terminal only in the foreground ($place)", ({ place, expected }) => {
    const log = join(repo, "log");
    useSsh(`case "$*" in *BatchMode*) batch=yes;; *) batch=no;; esac
read typed 2>/dev/null < /dev/tty
echo "typed=$typed batch=$batch" > "${log}"\nexit 255`);
    const module = new URL("../../../src/shared/git-network.ts", import.meta.url).href;
    const entry = join(repo, "entry.ts");
    writeFileSync(
      entry,
      `import { syncRemoteGitOutput } from ${JSON.stringify(module)};\n` +
        `try { syncRemoteGitOutput(${JSON.stringify(remote(20))}, ["ls-remote", "origin"]); } catch {}\n`,
    );
    const run = `"${process.execPath}" --import tsx "${entry}"`;
    const command = place === "foreground" ? run : `bash -c 'set -m; ${run} & wait'`;
    vi.stubEnv("CI", undefined);
    spawnSync("script", ["-qec", command, "/dev/null"], { input: "secret\n", timeout: 25_000 });
    expect(readFileSync(log, "utf8").trim()).toBe(expected);
  });

  it.each([true, false])("stops every descendant at the limit (terminal: %s)", (interactive) => {
    const pids = join(repo, "pids");
    useSsh(`trap '' TERM\nsleep 30 &\necho "$$ $!" > "${pids}"\nwait\nsleep 30`);
    expect(() => read(1, interactive)).toThrow("stopped after 1s");
    for (const pid of readFileSync(pids, "utf8").trim().split(" ")) {
      const state = spawnSync("ps", ["-o", "stat=", "-p", pid], { encoding: "utf8" }).stdout.trim();
      expect(state === "" || state.startsWith("Z")).toBe(true);
    }
  });
});
