import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { gitOutput } from "../../../src/shared/git.js";
import {
  canPromptOnTerminal,
  isForegroundStat,
  nonInteractiveGitEnvironment,
  syncRemoteGitOutput,
  syncRemoteGitResult,
  type SyncRemoteGitResult,
} from "../../../src/shared/git-network.js";
import type { OutputLocale } from "../../../src/shared/output-locale.js";

const MODULE = new URL("../../../src/shared/git-network.ts", import.meta.url).href;

/** プロセスが動いていれば true。POSIX では、init が回収する前のゾンビを終わったものとして扱う。 */
function isRunning(pid: number): boolean {
  if (process.platform !== "win32") {
    const ps = spawnSync("ps", ["-o", "stat=", "-p", String(pid)], { encoding: "utf8" });
    const state = ps.stdout.trim();
    return state !== "" && !state.startsWith("Z");
  }
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code !== "ESRCH";
  }
}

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

  it("finds no terminal in a process detached from it", async () => {
    const code = `import { canPromptOnTerminal } from ${JSON.stringify(MODULE)};
console.log(canPromptOnTerminal({}));`;
    const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", code], {
      detached: true,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", (chunk: string) => (stdout += chunk));
    child.stderr.setEncoding("utf8").on("data", (chunk: string) => (stderr += chunk));
    await once(child, "close");
    expect(stdout.trim(), stderr).toBe("false");
  });
});

// どの OS でも流す（PJR-XDGK）。シェル・`ps`・実行ビットに頼らず、応答しないリモートは Git の `ext::` で
// 直に起動した Node で作る。子孫の停止は、Linux は `/proc`、macOS は `ps`、Windows は `taskkill` を通る。
describe("Git without a shell, on every platform (PJR-XDGK)", () => {
  let repo: string;
  let server: ChildProcess | undefined;

  beforeEach(() => {
    repo = mkdtempSync(join(tmpdir(), "specdojo-git-network-"));
    gitOutput(repo, ["init", "-q"]);
  });

  afterEach(() => {
    server?.kill();
    server = undefined;
    vi.unstubAllEnvs();
    // Windows では、止めたプロセスがファイルを離すまで少しかかる。
    rmSync(repo, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
  });

  const lsRemote = (fetchTimeoutSeconds: number, interactive: boolean): SyncRemoteGitResult =>
    syncRemoteGitResult(
      {
        repoRoot: repo,
        projectId: "prj-0001",
        remote: "origin",
        fetchTimeoutSeconds,
        locale: "en",
      },
      ["ls-remote", "origin"],
      interactive,
    );

  it.each([true, false])("stops every descendant at the limit (terminal: %s)", async (terminal) => {
    const log = join(repo, "log.json");
    const hang = join(repo, "hang.cjs");
    // 孫は標準エラーを引き継ぐ。孫が残ると、呼び出し元は出力の終わりを待ち続ける。
    writeFileSync(
      hang,
      `const { spawn } = require("node:child_process");
process.on("SIGTERM", () => {});
setTimeout(() => {}, 60_000);
if (process.argv[2] !== "child") {
  const stdio = ["ignore", "ignore", "inherit"];
  const child = spawn(process.execPath, [__filename, "child"], { stdio });
  const { GIT_TERMINAL_PROMPT: prompt, GCM_INTERACTIVE: manager } = process.env;
  const seen = { pids: [process.pid, child.pid], prompt, manager };
  require("node:fs").writeFileSync(${JSON.stringify(log)}, JSON.stringify(seen));
}
`,
    );
    // `ext::` の引数は空白で区切られる。
    const word = (text: string): string => text.replaceAll("%", "%%").replaceAll(" ", "% ");
    gitOutput(repo, ["config", "protocol.ext.allow", "always"]);
    gitOutput(repo, ["remote", "add", "origin", `ext::${word(process.execPath)} ${word(hang)}`]);
    for (const name of ["GIT_ALLOW_PROTOCOL", "GIT_TERMINAL_PROMPT", "GCM_INTERACTIVE"]) {
      vi.stubEnv(name, undefined);
    }

    const started = performance.now();
    // Windows の CI で Node を続けて起動しきれるよう、上限は 5 秒にする。
    const result = lsRemote(5, terminal);
    expect(result.stderr).toMatch(/^git ls-remote with origin was stopped after 5s/u);
    expect(performance.now() - started).toBeLessThan(25_000);

    const { pids, ...env } = JSON.parse(readFileSync(log, "utf8")) as { pids: number[] };
    expect(env).toEqual(terminal ? {} : { prompt: "0", manager: "never" });
    expect(pids).toHaveLength(2);
    // Windows の強制終了は、プロセスが消えるのを待たずに戻ることがある。ほかの OS では待たない。
    if (process.platform === "win32") {
      await vi.waitUntil(() => !pids.some(isRunning), { timeout: 5_000 });
    }
    expect(pids.filter(isRunning)).toEqual([]);
  });

  /** 認証を求める（401 を返す）HTTP のリモートを `origin` にする。 */
  async function useRemoteNeedingPassword(): Promise<void> {
    const portFile = join(repo, "port");
    const code = `const server = require("node:http").createServer((request, response) => {
  response.writeHead(401, { "WWW-Authenticate": 'Basic realm="test"' }).end();
});
server.listen(0, "127.0.0.1", () => {
  require("node:fs").writeFileSync(${JSON.stringify(portFile)}, server.address().port + ";");
});`;
    // Git を同期で待つ間も応答できるよう、別のプロセスで動かす。
    server = spawn(process.execPath, ["-e", code], { stdio: "ignore", windowsHide: true });
    const port = (): string => (existsSync(portFile) ? readFileSync(portFile, "utf8") : "");
    await vi.waitUntil(() => port().endsWith(";"), { timeout: 15_000 });
    const url = `http://127.0.0.1:${port().slice(0, -1)}/repo.git`;
    gitOutput(repo, ["remote", "add", "origin", url]);
    // 開発機の credential helper と askpass（VS Code など）には答えさせない。`core.askPass` は、空でも
    // 設定があると `SSH_ASKPASS` が読まれないため、利用者の設定ごと外す。
    gitOutput(repo, ["config", "credential.helper", ""]);
    const globalConfig = join(repo, "global.gitconfig");
    writeFileSync(globalConfig, "");
    vi.stubEnv("GIT_CONFIG_GLOBAL", globalConfig);
    for (const name of ["GIT_ASKPASS", "SSH_ASKPASS"]) vi.stubEnv(name, undefined);
    vi.stubEnv("NO_PROXY", "127.0.0.1");
    vi.stubEnv("no_proxy", "127.0.0.1");
  }

  it("does not ask for the password of an HTTP remote, and tells that it is needed", async () => {
    await useRemoteNeedingPassword();
    const { stderr } = lsRemote(10, false);
    expect(stderr).toMatch(/^The remote origin needs authentication/u);
    expect(stderr).toContain("terminal prompts disabled");
  });

  // 入力の画面を出すプログラム（askpass）の代わり。呼ばれたことを書き残し、パスワードを答える。
  // Git は Windows でも `#!/bin/sh` を自分で読んで起動する。パスは `/` で書く。
  const slashed = (path: string): string => path.replaceAll("\\", "/");
  type AskpassSetting = "GIT_ASKPASS" | "core.askPass" | "SSH_ASKPASS";
  const askpassSettings: AskpassSetting[] = ["GIT_ASKPASS", "core.askPass", "SSH_ASKPASS"];
  function useAskpass(setting: AskpassSetting): () => boolean {
    const log = join(repo, "asked");
    const program = join(repo, "askpass");
    writeFileSync(program, `#!/bin/sh\necho "$1" >> "${slashed(log)}"\necho secret\n`);
    chmodSync(program, 0o755);
    if (setting === "core.askPass") gitOutput(repo, ["config", "core.askPass", slashed(program)]);
    else vi.stubEnv(setting, slashed(program));
    return () => existsSync(log);
  }

  it.each(askpassSettings)(
    "opens no askpass without a terminal, also with %s (PJR-ACZD)",
    async (setting) => {
      await useRemoteNeedingPassword();
      const asked = useAskpass(setting);
      const { stderr } = lsRemote(10, false);
      expect(asked()).toBe(false);
      expect(stderr).toMatch(/^The remote origin needs authentication/u);
      expect(stderr).toContain("terminal prompts disabled");
    },
  );

  it.each(askpassSettings)(
    "keeps the askpass of %s for a user at the terminal (PJR-ACZD)",
    async (setting) => {
      await useRemoteNeedingPassword();
      const asked = useAskpass(setting);
      // 偽の askpass の答えは通らないため、失敗はする。端末のある実行には案内を足さない。
      const { status, stderr } = lsRemote(10, true);
      expect(asked()).toBe(true);
      expect(status).not.toBe(0);
      expect(stderr).not.toContain("needs authentication");
    },
  );

  it("still uses a credential helper without a terminal (PJR-ACZD)", async () => {
    await useRemoteNeedingPassword();
    const asked = useAskpass("GIT_ASKPASS");
    const used = join(repo, "helper-used");
    const helper = `!f() { echo used >> "${slashed(used)}"; echo username=user; echo password=secret; }; f`;
    gitOutput(repo, ["config", "--add", "credential.helper", helper]);
    const { stderr } = lsRemote(10, false);
    expect(existsSync(used)).toBe(true);
    expect(asked()).toBe(false);
    // helper の答えも通らない。入力は求めず、認証の失敗として案内する。
    expect(stderr).toMatch(/^The remote origin needs authentication/u);
    expect(stderr).toContain("Authentication failed");
  });

  it("stops Git when the caller ends first (PJR-ACZD)", async () => {
    const log = join(repo, "pid");
    const hang = join(repo, "hang.cjs");
    writeFileSync(
      hang,
      `require("node:fs").writeFileSync(${JSON.stringify(log)}, process.pid + ";");
setTimeout(() => {}, 120_000);
`,
    );
    const word = (text: string): string => text.replaceAll("%", "%%").replaceAll(" ", "% ");
    gitOutput(repo, ["config", "protocol.ext.allow", "always"]);
    gitOutput(repo, ["remote", "add", "origin", `ext::${word(process.execPath)} ${word(hang)}`]);
    const target = {
      repoRoot: repo,
      projectId: "prj-0001",
      remote: "origin",
      fetchTimeoutSeconds: 120,
      locale: "en",
    };
    const code = `import { syncRemoteGitResult } from ${JSON.stringify(MODULE)};
syncRemoteGitResult(${JSON.stringify(target)}, ["ls-remote", "origin"], false);`;
    const env = { ...process.env };
    delete env.GIT_ALLOW_PROTOCOL;
    const caller = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", code], {
      env,
      stdio: "ignore",
      windowsHide: true,
    });
    const written = (): string => (existsSync(log) ? readFileSync(log, "utf8") : "");
    await vi.waitUntil(() => written().endsWith(";"), { timeout: 30_000 });
    const remoteHelper = Number(written().slice(0, -1));
    expect(isRunning(remoteHelper)).toBe(true);

    // 呼び出し元は後片づけをせずに終わる。監視役は 1 秒ごとに呼び出し元を確かめる。
    caller.kill("SIGKILL");
    await once(caller, "exit");
    await vi.waitUntil(() => !isRunning(remoteHelper), { timeout: 15_000, interval: 200 });
  }, 60_000);

  it("asks nothing over SSH, also with the path of ssh.exe", () => {
    const ssh = '"C:\\Program Files\\OpenSSH\\ssh.exe" -F none';
    const env = nonInteractiveGitEnvironment(repo, { GIT_SSH_COMMAND: ssh, SSH_ASKPASS: "ask" });
    expect(env).toMatchObject({
      GIT_SSH_COMMAND: `${ssh} -oBatchMode=yes`,
      SSH_ASKPASS_REQUIRE: "never",
      GIT_ASKPASS: "",
    });
    // `BatchMode` を足せない SSH のコマンドや古い ssh にも、askpass を渡さない。
    expect(env).not.toHaveProperty("SSH_ASKPASS");
  });
});

// Windows では飛ばす: `#!/bin/sh` の偽の ssh、`ps` で見るプロセスのグループ、`/dev/tty` に頼るため。
// 時間の上限・子孫の停止・認証の案内は、上の「on every platform」で Windows でも確かめる。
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

  // 疑似端末は `script` で作る。Linux で util-linux の `script` が無い環境では、作れないため飛ばす。
  // macOS では `/proc` が無く、端末の前面かどうかを `ps` で決める経路を通る。
  const macos = process.platform === "darwin";
  const hasPseudoTerminal =
    macos || (process.platform === "linux" && spawnSync("script", ["--version"]).status === 0);
  /**
   * `command` を疑似端末で動かし、`ready` ができてから `secret` を打ち、`done` ができるまで入力を
   * 閉じない。先に打つと端末の用意の前に届いて捨てられることがあり、先に閉じると `script` が端末へ
   * 入力の終わりを送るため、どちらも待ち時間ではなくファイルの有無で合わせる（PJR-ACZD）。
   * Node が渡す標準入力はソケットで、macOS の `script` は扱えないため、シェルのパイプで渡す。
   */
  function typeSecretInto(command: string, ready: string, done: string): void {
    const waitFor = (file: string): string =>
      `n=0; until [ -e "${file}" ] || [ $n -ge 200 ]; do sleep 0.1; n=$((n + 1)); done`;
    const terminal = macos ? 'script -q /dev/null sh -c "$1"' : 'script -qec "$1" /dev/null';
    const typed = `{ ${waitFor(ready)}; echo secret; ${waitFor(done)}; } | ${terminal}`;
    spawnSync("sh", ["-c", typed, "sh", command], { timeout: 50_000 });
  }
  it.skipIf(!hasPseudoTerminal).each([
    { place: "foreground", expected: "typed=secret batch=no" },
    { place: "background", expected: "typed= batch=yes" },
  ])(
    "reads the terminal only in the foreground ($place)",
    ({ place, expected }) => {
      const log = join(repo, "log");
      const ready = join(repo, "ready");
      const done = join(repo, "done");
      // 読む直前に `ready` を作る。結果は書き終えてから `done` で知らせる。
      useSsh(`case "$*" in *BatchMode*) batch=yes;; *) batch=no;; esac
: > "${ready}"
read typed 2>/dev/null < /dev/tty
echo "typed=$typed batch=$batch" > "${log}"
: > "${done}"\nexit 255`);
      const entry = join(repo, "entry.ts");
      writeFileSync(
        entry,
        `import { syncRemoteGitOutput } from ${JSON.stringify(MODULE)};\n` +
          `try { syncRemoteGitOutput(${JSON.stringify(remote(20))}, ["ls-remote", "origin"]); } catch {}\n`,
      );
      const run = `"${process.execPath}" --import tsx "${entry}"`;
      const command = place === "foreground" ? run : `bash -c 'set -m; ${run} & wait'`;
      vi.stubEnv("CI", undefined);
      typeSecretInto(command, ready, done);
      expect(readFileSync(log, "utf8").trim()).toBe(expected);
    },
    60_000,
  );

  it.each([true, false])("stops every descendant at the limit (terminal: %s)", (interactive) => {
    const pids = join(repo, "pids");
    useSsh(`trap '' TERM\nsleep 30 &\necho "$$ $!" > "${pids}"\nwait\nsleep 30`);
    expect(() => read(1, interactive)).toThrow("stopped after 1s");
    const started = readFileSync(pids, "utf8").trim().split(" ").map(Number);
    expect(started).toHaveLength(2);
    expect(started.filter(isRunning)).toEqual([]);
  });
});
