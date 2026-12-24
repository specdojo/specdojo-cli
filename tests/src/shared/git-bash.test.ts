import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { withAgentExtraRoots } from "../../../src/exec/task-repos.js";
import {
  agentCommandSpawn,
  gitBashProblem,
  GIT_BASH_ENV,
  resolveGitBash,
} from "../../../src/shared/git-bash.js";

const DEFAULT_BASH = "C:\\Program Files\\Git\\bin\\bash.exe";
const only =
  (...files: string[]) =>
  (file: string) =>
    files.includes(file);

describe("resolveGitBash", () => {
  it("prefers the path the user set over git and the default location", () => {
    const custom = "D:\\tools\\Git\\bin\\bash.exe";
    expect(
      resolveGitBash({
        env: { specdojo_git_bash: custom, ProgramFiles: "C:\\Program Files" },
        exists: only(custom, DEFAULT_BASH),
        gitExecPath: () => "C:/Program Files/Git/mingw64/libexec/git-core",
      }),
    ).toEqual({ path: custom });
  });

  it("derives bash.exe from the git installation before the default location", () => {
    const portable = "D:\\scoop\\apps\\git\\current\\bin\\bash.exe";
    expect(
      resolveGitBash({
        env: { ProgramFiles: "C:\\Program Files" },
        exists: only(portable, DEFAULT_BASH),
        gitExecPath: () => "D:/scoop/apps/git/current/mingw64/libexec/git-core",
      }),
    ).toEqual({ path: portable });
  });

  it.each([undefined, "/usr/lib/git-core"])(
    "falls back to the default locations when git reports %s",
    (execPath) => {
      const perUser = "C:\\Users\\alice\\AppData\\Local\\Programs\\Git\\bin\\bash.exe";
      expect(
        resolveGitBash({
          env: {
            ProgramFiles: "C:\\Program Files",
            LOCALAPPDATA: "C:\\Users\\alice\\AppData\\Local",
          },
          exists: only(perUser),
          gitExecPath: () => execPath,
        }),
      ).toEqual({ path: perUser });
    },
  );

  it.each([
    "C:\\Windows\\System32\\bash.exe",
    "c:/windows/system32/bash.exe",
    "C:\\Users\\alice\\AppData\\Local\\Microsoft\\WindowsApps\\bash.exe",
  ])("never selects the WSL bash.exe: %s", (wsl) => {
    expect(
      resolveGitBash({
        env: { [GIT_BASH_ENV]: wsl, ProgramFiles: "C:\\Program Files" },
        exists: () => true,
        gitExecPath: () => undefined,
      }),
    ).toEqual({ configured: wsl });
  });
});

describe("gitBashProblem", () => {
  const missing = { env: {}, exists: () => false, gitExecPath: () => undefined };

  it("points to Git for Windows in both languages", () => {
    const ja = gitBashProblem({ ...missing, platform: "win32", locale: "ja" });
    const en = gitBashProblem({ ...missing, platform: "win32", locale: "en" });
    expect(ja).toContain("導入してください");
    expect(en).toContain("Install it from https://gitforwindows.org/");
    expect(ja).toContain(GIT_BASH_ENV);
  });

  it("names the configured path that cannot be used", () => {
    const env = { [GIT_BASH_ENV]: "D:\\none\\bash.exe" };
    expect(gitBashProblem({ ...missing, platform: "win32", env, locale: "en" })).toContain(
      "D:\\none\\bash.exe",
    );
  });

  it("is silent on POSIX", () => {
    expect(gitBashProblem({ ...missing, platform: "linux" })).toBeUndefined();
  });
});

describe("agentCommandSpawn", () => {
  it("keeps shell: true and the environment on POSIX", () => {
    const env = { PATH: "/bin" };
    expect(agentCommandSpawn("claude -p 'a b'", env, { platform: "linux" })).toEqual({
      command: "claude -p 'a b'",
      args: [],
      shell: true,
      env,
    });
  });

  it("stops with the guidance when Windows has no Git Bash", () => {
    expect(() =>
      agentCommandSpawn(
        "claude",
        {},
        { platform: "win32", exists: () => false, gitExecPath: () => undefined },
      ),
    ).toThrow("https://gitforwindows.org/");
  });

  // Windows で組み立てた起動を、この機械の bash で実際に動かす。Windows では実物の Git Bash を使うため、
  // MSYS のパスの変換も確かめる。
  it("passes quotes, leading assignments, paths with spaces, and stdin as on Linux", () => {
    const onWindows = process.platform === "win32";
    const root = onWindows ? "C:\\ws\\my app" : "/ws/my app";
    const script =
      "const {OPENCODE_CONFIG_CONTENT,FLAG,SPECDOJO_AGENT_COMMAND}=process.env;" +
      "console.log(JSON.stringify({args:process.argv.slice(1),OPENCODE_CONFIG_CONTENT,FLAG,left:SPECDOJO_AGENT_COMMAND}))";
    const base =
      `FLAG=/api '${process.execPath}' -e '${script}' -- ` +
      `--agent executor --tool 'shell(git log:*)' 'Edit(//c/ws/**)' /slash 'back\\\\slash' "$(cat)"`;
    const command = withAgentExtraRoots(base, "claude", [root]);
    const launch = agentCommandSpawn(
      command,
      onWindows ? { ...process.env } : { ...process.env, [GIT_BASH_ENV]: DEFAULT_BASH },
      { platform: "win32", ...(onWindows ? {} : { exists: only(DEFAULT_BASH) }) },
    );
    expect(launch.shell).toBe(false);

    const result = spawnSync(onWindows ? launch.command : "bash", launch.args, {
      env: launch.env,
      input: "/first line\nsecond line\n",
      encoding: "utf8",
    });

    expect(result.stderr).toBe("");
    const actual = JSON.parse(result.stdout) as { args: string[]; FLAG: string; left?: string };
    expect(actual.FLAG).toBe("/api");
    expect(actual.left).toBeUndefined();
    expect(actual.args.slice(0, 9)).toEqual([
      "--agent",
      "executor",
      "--tool",
      "shell(git log:*)",
      "Edit(//c/ws/**)",
      "/slash",
      "back\\\\slash",
      "/first line\nsecond line",
      "--add-dir",
    ]);
    expect(actual.args[9]).toBe(root);
  });

  it("returns the exit code of the command", () => {
    const launch = agentCommandSpawn(
      "exit 7",
      { ...process.env, ProgramFiles: "C:\\Program Files", [GIT_BASH_ENV]: "" },
      { platform: "win32", exists: only(DEFAULT_BASH), gitExecPath: () => undefined },
    );
    expect(launch.command).toBe(DEFAULT_BASH);
    if (process.platform === "win32") return;
    expect(spawnSync("bash", launch.args, { env: launch.env }).status).toBe(7);
  });
});
