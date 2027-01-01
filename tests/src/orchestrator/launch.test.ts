import { type spawn } from "node:child_process";
import { EventEmitter } from "node:events";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { constants as osConstants, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildOrchestratorLaunch,
  orchestratorPromptArguments,
  resolveOrchestratorLaunch,
  runOrchestratorLaunch,
  type OrchestratorLaunch,
} from "../../../src/orchestrator/launch.js";
import { orchestratorGreetingText } from "../../../src/orchestrator/greeting.js";
import { claudeRulePath } from "../../../src/exec/task-repos.js";
import { platformSpawn } from "../../../src/shared/platform-spawn.js";
import { antigravityPermissionPath, resolvedSlashPath } from "../../helpers/platform-path.js";

// Repository roots are resolved; on Windows `/workspace/app1` lands on the current drive.
const claudeEdit = (root: string): string => `Edit(/${claudeRulePath(resolve(root))}/**)`;

const originalCwd = process.cwd();
const originalProject = process.env.SPECDOJO_PROJECT;

const testLaunch: OrchestratorLaunch = {
  command: "provider-cli",
  args: ["--interactive"],
  cwd: "/workspace/project",
  env: { PATH: "/bin" },
};

function launchTestProcess() {
  const child = Object.assign(new EventEmitter(), {
    kill: vi.fn(() => true),
  });
  const spawnProcess = vi.fn(() => child) as unknown as typeof spawn;
  const signalProcess = new EventEmitter();
  const result = runOrchestratorLaunch(testLaunch, spawnProcess, signalProcess);
  return { child, spawnProcess, signalProcess, result };
}

afterEach(() => {
  process.chdir(originalCwd);
  if (originalProject === undefined) delete process.env.SPECDOJO_PROJECT;
  else process.env.SPECDOJO_PROJECT = originalProject;
});

describe("buildOrchestratorLaunch", () => {
  it("launches agy with one session profile and read-only references", () => {
    const launch = buildOrchestratorLaunch({
      provider: "antigravity",
      providerArgs: ["--model", "fixture", "-i", "prompt"],
      cwd: "/workspace/project",
      repoRoots: ["/workspace/app"],
      referenceRoots: ["/reference/library"],
      env: {},
    });
    expect(launch.command).toBe("agy");
    expect(launch.args.slice(0, 4)).toEqual(["--model", "fixture", "-i", "prompt"]);
    expect(launch.args.filter((arg) => arg === "--settings")).toHaveLength(1);
    const settings = JSON.parse(launch.args.at(-1)!);
    expect(settings.permissions.allow).toContain(
      `write_file(${antigravityPermissionPath("/workspace/app")}/)`,
    );
    expect(settings.permissions.allow).toContain(
      `read_file(${antigravityPermissionPath("/reference/library")}/)`,
    );
    expect(settings.permissions.deny).toContain(
      `write_file(${antigravityPermissionPath("/reference/library")}/)`,
    );
    expect(settings.permissions.deny).toContain(
      `read_file(${antigravityPermissionPath("/reference/library", ".env")})`,
    );
  });

  const repoRoots = ["/workspace/app1", "/workspace/admin-ui"];

  it("adds Claude references with an explicit edit deny and keeps product write access", () => {
    const launch = buildOrchestratorLaunch({
      provider: "claude",
      providerArgs: [],
      repoRoots: [repoRoots[0]],
      referenceRoots: ["/reference/library"],
      cwd: "/workspace/project",
      env: {},
    });
    expect(launch.args).toEqual([
      "--add-dir",
      resolve(repoRoots[0]),
      "--allowedTools",
      claudeEdit("/workspace/app1"),
      "--add-dir",
      "/reference/library",
      "--disallowedTools",
      "Edit(//reference/library/**)",
    ]);
    expect(launch.args).not.toContain("Write(//reference/library/**)");
  });

  it("never adds Codex references to writable roots", () => {
    const launch = buildOrchestratorLaunch({
      provider: "codex",
      providerArgs: ["prompt"],
      repoRoots: [repoRoots[0]],
      referenceRoots: ["/reference/library"],
      cwd: "/workspace/project",
      env: {},
    });
    expect(launch.args).toEqual([
      "prompt",
      "--add-dir",
      resolve(repoRoots[0]),
      "--sandbox",
      "workspace-write",
      "-c",
      "sandbox_workspace_write.writable_roots=[]",
      "-c",
      "sandbox_workspace_write.exclude_slash_tmp=true",
      "-c",
      "sandbox_workspace_write.exclude_tmpdir_env_var=true",
    ]);
    expect(launch.args).not.toContain("/reference/library");
  });

  it("denies Copilot writes to reference descendants", () => {
    const launch = buildOrchestratorLaunch({
      provider: "copilot",
      providerArgs: ["--allow-tool", "write"],
      repoRoots: [],
      referenceRoots: ["/reference/library"],
      cwd: "/workspace/project",
      env: {},
    });
    expect(launch.args).toEqual([
      "--allow-tool",
      "write",
      "--add-dir",
      "/reference/library",
      "--deny-tool",
      "write(/reference/library/**)",
    ]);
  });

  it("merges OpenCode read-only references after broad edit allows", () => {
    const launch = buildOrchestratorLaunch({
      provider: "opencode",
      providerArgs: ["--agent", "orch"],
      repoRoots: [repoRoots[0]],
      referenceRoots: ["/reference/library"],
      cwd: "/workspace/project",
      env: {
        OPENCODE_CONFIG_CONTENT: JSON.stringify({
          agent: {
            orch: { permission: { edit: { "../../reference/library/**": "allow", "*": "allow" } } },
          },
          autoupdate: false,
        }),
      },
    });
    const config = JSON.parse(launch.env.OPENCODE_CONFIG_CONTENT!) as {
      autoupdate: boolean;
      agent: {
        orch: {
          permission: { external_directory: Record<string, string>; edit: Record<string, string> };
        };
      };
    };
    expect(config.autoupdate).toBe(false);
    expect(config.agent.orch.permission.external_directory).toEqual({
      "*": "deny",
      [`${resolvedSlashPath("/workspace/app1")}/**`]: "allow",
      [`${resolvedSlashPath("/reference/library")}/**`]: "allow",
    });
    expect(Object.entries(config.agent.orch.permission.edit)).toEqual([
      ["*", "allow"],
      ["../app1/**", "allow"],
      ["../../reference/library/**", "deny"],
    ]);
  });

  it("requires an explicit OpenCode agent for reference-only launches", () => {
    expect(() =>
      buildOrchestratorLaunch({
        provider: "opencode",
        providerArgs: [],
        repoRoots: [],
        referenceRoots: ["/reference/library"],
        cwd: "/workspace/project",
        env: {},
      }),
    ).toThrow("requires --agent");
  });

  it("treats glob characters in Claude and Copilot reference paths literally", () => {
    const options = {
      providerArgs: [],
      repoRoots: [],
      referenceRoots: ["/reference/lib[1]"],
      cwd: "/workspace/project",
      env: {},
    };
    expect(buildOrchestratorLaunch({ ...options, provider: "claude" }).args).toContain(
      "Edit(//reference/lib\\[1\\]/**)",
    );
    expect(buildOrchestratorLaunch({ ...options, provider: "copilot" }).args).toContain(
      "write(/reference/lib[[]1[]]/**)",
    );
  });

  it("normalizes backslashes before escaping every Claude reference glob character", () => {
    const launch = buildOrchestratorLaunch({
      provider: "claude",
      providerArgs: [],
      repoRoots: [],
      referenceRoots: ["/reference/\\[one]\\*two?\\[three]"],
      cwd: "/workspace/project",
      env: {},
    });

    expect(launch.args).toContain("Edit(//reference//\\[one\\]/\\*two\\?/\\[three\\]/**)");
  });

  it("reuses exec extra-root arguments for claude", () => {
    const launch = buildOrchestratorLaunch({
      provider: "claude",
      providerArgs: ["--agent", "specdojo-orchestrator", "--model", "opus", "--verbose"],
      repoRoots,
      cwd: "/workspace/project",
      env: { PATH: "/bin" },
    });

    expect(launch.command).toBe("claude");
    expect(launch.args).toEqual([
      "--agent",
      "specdojo-orchestrator",
      "--model",
      "opus",
      "--verbose",
      "--add-dir",
      resolve("/workspace/app1"),
      resolve("/workspace/admin-ui"),
      "--allowedTools",
      claudeEdit("/workspace/app1"),
      claudeEdit("/workspace/admin-ui"),
    ]);
  });

  it("reuses repeated --add-dir arguments for codex and copilot", () => {
    for (const [provider, executable] of [
      ["codex", "codex"],
      ["copilot", "copilot"],
    ] as const) {
      const launch = buildOrchestratorLaunch({
        provider,
        providerArgs: ["original", "--user-option"],
        repoRoots,
        cwd: "/workspace/project",
        env: {},
      });

      expect(launch.command).toBe(executable);
      expect(launch.args).toEqual([
        "original",
        "--user-option",
        "--add-dir",
        resolve("/workspace/app1"),
        "--add-dir",
        resolve("/workspace/admin-ui"),
      ]);
    }
  });

  it("injects an OpenCode agent override that denies undeclared external directories", () => {
    const launch = buildOrchestratorLaunch({
      provider: "opencode",
      providerArgs: ["--agent", "specdojo-orchestrator", "--print-logs"],
      repoRoots,
      cwd: "/workspace/project",
      env: {
        PATH: "/bin",
        OPENCODE_CONFIG_CONTENT: JSON.stringify({ autoupdate: false, agent: { other: {} } }),
      },
    });

    expect(launch.command).toBe("opencode");
    expect(launch.args).toEqual(["--agent", "specdojo-orchestrator", "--print-logs"]);
    const config = JSON.parse(launch.env.OPENCODE_CONFIG_CONTENT ?? "") as {
      autoupdate: boolean;
      agent: Record<
        string,
        {
          permission?: {
            external_directory?: Record<string, string>;
            edit?: Record<string, string>;
          };
        }
      >;
    };
    expect(config.autoupdate).toBe(false);
    expect(config.agent.other).toEqual({});
    expect(config.agent["specdojo-orchestrator"].permission?.external_directory).toEqual({
      "*": "deny",
      [`${resolvedSlashPath("/workspace/app1")}/**`]: "allow",
      [`${resolvedSlashPath("/workspace/admin-ui")}/**`]: "allow",
    });
    // OpenCode matches edit by the path relative to its cwd (PJR-08EK).
    expect(config.agent["specdojo-orchestrator"].permission?.edit).toEqual({
      "../app1/**": "allow",
      "../admin-ui/**": "allow",
    });
    expect(launch.env.OPENCODE_CONFIG_CONTENT).not.toContain("/workspace/undeclared");
  });

  it("keeps other provider commands unchanged when the project has no repos", () => {
    for (const provider of ["claude", "codex", "copilot", "opencode"] as const) {
      const env = { PATH: "/bin", OPENCODE_CONFIG_CONTENT: '{"autoupdate":false}' };
      const args = ["--agent", "specdojo-orchestrator", "--user-option"];
      const launch = buildOrchestratorLaunch({
        provider,
        providerArgs: args,
        repoRoots: [],
        cwd: "/workspace/project",
        env,
      });

      expect(launch.args).toEqual(args);
      expect(launch.env).toEqual(env);
    }
  });
});

describe("resolveOrchestratorLaunch", () => {
  it("uses --project before SPECDOJO_PROJECT and includes only that project's repos", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-orchestrator-"));
    try {
      mkdirSync(join(root, ".specdojo"), { recursive: true });
      mkdirSync(join(root, "explicit-app"));
      mkdirSync(join(root, "env-app"));
      mkdirSync(join(root, "current-app"));
      writeFileSync(
        join(root, ".specdojo", "specdojo.config.json"),
        JSON.stringify({
          version: 1,
          current_project: "current",
          projects: {
            explicit: { repos: [{ name: "explicit-app", path: "explicit-app" }] },
            env: { repos: [{ name: "env-app", path: "env-app" }] },
            current: { repos: [{ name: "current-app", path: "current-app" }] },
          },
        }),
      );
      process.chdir(root);
      process.env.SPECDOJO_PROJECT = "env";

      const launch = resolveOrchestratorLaunch({
        provider: "codex",
        providerArgs: ["prompt"],
        project: "explicit",
      });

      expect(launch.args).toEqual(["prompt", "--add-dir", join(root, "explicit-app")]);
      expect(launch.args).not.toContain(join(root, "env-app"));
      expect(launch.args).not.toContain(join(root, "current-app"));

      const fromEnvironment = resolveOrchestratorLaunch({
        provider: "codex",
        providerArgs: [],
        greeting: false,
      });
      expect(fromEnvironment.args).toEqual(["--add-dir", join(root, "env-app")]);

      delete process.env.SPECDOJO_PROJECT;
      const fromCurrent = resolveOrchestratorLaunch({
        provider: "codex",
        providerArgs: [],
        greeting: false,
      });
      expect(fromCurrent.args).toEqual(["--add-dir", join(root, "current-app")]);

      writeFileSync(
        join(root, ".specdojo", "specdojo.config.json"),
        JSON.stringify({
          version: 1,
          projects: {
            explicit: { repos: [{ name: "explicit-app", path: "explicit-app" }] },
            env: { repos: [{ name: "env-app", path: "env-app" }] },
          },
        }),
      );
      const fromFirstProject = resolveOrchestratorLaunch({
        provider: "codex",
        providerArgs: [],
        greeting: false,
      });
      expect(fromFirstProject.args).toEqual(["--add-dir", join(root, "explicit-app")]);
    } finally {
      process.chdir(originalCwd);
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("resolves configured repos from the main checkout while launching in an agent worktree", () => {
    const fixtureRoot = mkdtempSync(join(tmpdir(), "specdojo-orchestrator-worktree-"));
    const mainRoot = join(fixtureRoot, "repo");
    const worktreeRoot = join(fixtureRoot, "worktrees", "codex-work");
    const productRoot = join(fixtureRoot, "specdojo-lp");
    const config = JSON.stringify({
      version: 1,
      current_project: "prj-0002",
      projects: {
        "prj-0002": { repos: [{ name: "specdojo-lp", path: "../specdojo-lp" }] },
      },
    });
    try {
      mkdirSync(join(mainRoot, ".specdojo"), { recursive: true });
      mkdirSync(join(worktreeRoot, ".specdojo"), { recursive: true });
      mkdirSync(productRoot);
      writeFileSync(join(mainRoot, ".specdojo", "specdojo.config.json"), config);
      writeFileSync(join(worktreeRoot, ".specdojo", "specdojo.config.json"), config);
      process.chdir(worktreeRoot);

      const launch = resolveOrchestratorLaunch({
        provider: "codex",
        providerArgs: ["prompt"],
        env: {
          PATH: "/bin",
          SPECDOJO_ORCHESTRATOR_CONFIG_ROOT: mainRoot,
        },
      });

      expect(launch.cwd).toBe(worktreeRoot);
      expect(launch.args).toEqual(["prompt", "--add-dir", productRoot]);
      expect(launch.env.SPECDOJO_ORCHESTRATOR_CONFIG_ROOT).toBeUndefined();
    } finally {
      process.chdir(originalCwd);
      rmSync(fixtureRoot, { recursive: true, force: true });
    }
  });

  it.each([true, false])(
    "requires declared external-project repositories (exists: %s)",
    (exists) => {
      const root = mkdtempSync(join(tmpdir(), "specdojo-orchestrator-external-"));
      const productRoot = join(root, "product");
      const externalRoot = join(root, "external-project");
      try {
        mkdirSync(join(root, ".specdojo"), { recursive: true });
        mkdirSync(productRoot);
        if (exists) mkdirSync(externalRoot);
        writeFileSync(
          join(root, ".specdojo", "specdojo.config.json"),
          JSON.stringify({
            version: 1,
            current_project: "local",
            projects: {
              local: { repos: [{ name: "product", path: "product" }] },
            },
            external_projects: {
              customer: { path: "external-project", project_id: "remote" },
            },
          }),
        );
        process.chdir(root);

        if (!exists) {
          expect(() =>
            resolveOrchestratorLaunch({ provider: "codex", providerArgs: ["prompt"] }),
          ).toThrow(
            `external_projects.customer.path "external-project" does not exist ` +
              `(project_id "remote", resolved to ${externalRoot})`,
          );
          return;
        }

        const launch = resolveOrchestratorLaunch({
          provider: "codex",
          providerArgs: ["prompt"],
        });

        expect(launch.args).toEqual([
          "prompt",
          "--add-dir",
          productRoot,
          "--add-dir",
          externalRoot,
        ]);
      } finally {
        process.chdir(originalCwd);
        rmSync(root, { recursive: true, force: true });
      }
    },
  );
});

describe("resolveOrchestratorLaunch greeting", () => {
  let root: string;
  const writeConfig = (extra: Record<string, unknown> = {}): void =>
    writeFileSync(
      join(root, ".specdojo", "specdojo.config.json"),
      JSON.stringify({
        version: 1,
        current_project: "local",
        projects: { local: { repos: [{ name: "app", path: "app" }] } },
        ...extra,
      }),
    );
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "specdojo-orchestrator-greeting-"));
    mkdirSync(join(root, ".specdojo"), { recursive: true });
    mkdirSync(join(root, "app"));
    writeConfig();
    writeFileSync(join(root, "orchestrator.md"), "# Title\n\nBody\n");
    delete process.env.SPECDOJO_PROJECT;
    process.chdir(root);
    // 合図に起動の時刻が入るため、時刻を止めて比べる。
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-31T12:00:00Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
    process.chdir(originalCwd);
    rmSync(root, { recursive: true, force: true });
  });

  const agentArgs = ["--agent", "specdojo-orchestrator"];
  const rootArgs = ["--add-dir", "app", "--allowedTools", "Edit"];

  it.each([
    ["Asia/Tokyo", "2026-12-31（木）21:00 Asia/Tokyo、時間帯の区分は夜"],
    ["America/New_York", "2026-12-31（木）07:00 America/New_York、時間帯の区分は朝"],
  ])("puts the local time of register_date_timezone %s in the greeting", (timeZone, expected) => {
    writeConfig({ projects: { local: { run: { register_date_timezone: timeZone } } } });
    const launch = resolveOrchestratorLaunch({ provider: "claude", providerArgs: agentArgs });
    expect(launch.args[0]).toContain(expected);
  });

  it("uses the time zone of the environment without a project", () => {
    writeConfig({ current_project: undefined, projects: {} });
    const launch = resolveOrchestratorLaunch({
      provider: "claude",
      providerArgs: agentArgs,
      now: new Date("2026-12-31T00:00:00Z"),
      env: {},
    });
    expect(launch.args[0]).toBe(
      orchestratorGreetingText("ja", { now: new Date("2026-12-31T00:00:00Z") }),
    );
  });

  it("passes the greeting first by default and keeps the arguments without it", () => {
    const launch = resolveOrchestratorLaunch({ provider: "claude", providerArgs: agentArgs });
    const greeting = orchestratorGreetingText("ja");
    expect(launch.args.slice(0, 3)).toEqual([greeting, ...agentArgs]);
    expect(launch.args.slice(3, 5)).toEqual(["--add-dir", join(root, "app")]);
    expect(launch.argsWithoutGreeting).toEqual(launch.args.slice(1));
  });

  it("writes the greeting in output_locale", () => {
    writeConfig({ output_locale: "en" });
    const launch = resolveOrchestratorLaunch({ provider: "opencode", providerArgs: agentArgs });
    expect(launch.args).toEqual(["--prompt", orchestratorGreetingText("en"), ...agentArgs]);
    expect(launch.argsWithoutGreeting).toEqual(agentArgs);
  });

  it.each([
    ["--no-greeting", { providerArgs: agentArgs, greeting: false }],
    ["a prompt from the user", { providerArgs: [...agentArgs, "fix the build"] }],
    ["--continue", { providerArgs: [...agentArgs, "--continue"] }],
    ["--resume", { providerArgs: [...agentArgs, "--resume", "session-id"] }],
  ])("does not pass the greeting with %s", (_name, options) => {
    const launch = resolveOrchestratorLaunch({ provider: "claude", ...options });
    expect(launch.args.slice(0, options.providerArgs.length)).toEqual(options.providerArgs);
    expect(launch.argsWithoutGreeting).toBeUndefined();
  });

  it("does not count the values of the user's variadic options as a prompt", () => {
    const launch = resolveOrchestratorLaunch({ provider: "claude", providerArgs: rootArgs });
    expect(launch.args.slice(0, 5)).toEqual([orchestratorGreetingText("ja"), ...rootArgs]);
  });

  it("does not pass the greeting when codex resumes a conversation", () => {
    const launch = resolveOrchestratorLaunch({ provider: "codex", providerArgs: ["resume"] });
    expect(launch.args).toEqual(["resume", "--add-dir", join(root, "app")]);
    expect(launch.argsWithoutGreeting).toBeUndefined();
  });

  it.each(["codex", "antigravity"] as const)(
    "adds the greeting after the --prompt-file content for %s",
    (provider) => {
      // On Windows the prompt names the file instead of carrying its content (see below).
      const expected = (greeting?: string): string[] => [
        ...orchestratorPromptArguments({
          provider,
          promptFile: "orchestrator.md",
          cwd: process.cwd(),
          greeting,
        }),
        "--model",
        "model",
      ];
      const options = {
        provider,
        providerArgs: ["--model", "model"],
        promptFile: "orchestrator.md",
      };
      const launch = resolveOrchestratorLaunch(options);
      const first = expected(orchestratorGreetingText("ja"));
      expect(launch.args.slice(0, first.length)).toEqual(first);
      expect(first.join("\n")).toContain(orchestratorGreetingText("ja"));
      const plain = expected();
      expect(launch.argsWithoutGreeting?.slice(0, plain.length)).toEqual(plain);
      expect(resolveOrchestratorLaunch({ ...options, greeting: false }).args).toEqual(
        launch.argsWithoutGreeting,
      );
    },
  );
});

describe("orchestratorPromptArguments", () => {
  let root: string;
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "specdojo-prompt-file-"));
    writeFileSync(join(root, "orchestrator.md"), "# Title\n\nBody\n\n");
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it("keeps the greeting in the same single instruction", () => {
    const options = { promptFile: "orchestrator.md", cwd: root, greeting: "greeting" };
    expect(
      orchestratorPromptArguments({ ...options, provider: "codex", platform: "linux" }),
    ).toEqual(["# Title\n\nBody\n\ngreeting"]);
    const [flag, prompt, ...rest] = orchestratorPromptArguments({
      ...options,
      provider: "antigravity",
      platform: "win32",
      locale: "en",
    });
    expect([flag, rest]).toEqual(["-i", []]);
    expect(prompt).toMatch(/orchestrator\.md.* greeting$/u);
    expect(prompt).not.toMatch(/[\r\n]/);
  });

  it("passes the content like $(cat <file>) on POSIX", () => {
    const options = { promptFile: "orchestrator.md", cwd: root, platform: "linux" as const };
    expect(orchestratorPromptArguments({ ...options, provider: "codex" })).toEqual([
      "# Title\n\nBody",
    ]);
    expect(orchestratorPromptArguments({ ...options, provider: "antigravity" })).toEqual([
      "-i",
      "# Title\n\nBody",
    ]);
  });

  it.each(["ja", "en"] as const)(
    "passes one line that names the file on Windows (%s)",
    (locale) => {
      const [prompt] = orchestratorPromptArguments({
        provider: "codex",
        promptFile: "orchestrator.md",
        cwd: root,
        platform: "win32",
        locale,
      });
      expect(prompt).toContain(join(root, "orchestrator.md").replaceAll("\\", "/"));
      expect(prompt).not.toMatch(/[\r\n]/);
      // shim でも止まらない。
      expect(() => platformSpawn("codex.cmd", [prompt], { platform: "win32" })).not.toThrow();
    },
  );

  it("rejects a missing file and a provider that selects its instructions with --agent", () => {
    expect(() =>
      orchestratorPromptArguments({
        provider: "codex",
        promptFile: "none.md",
        cwd: root,
        locale: "en",
      }),
    ).toThrow("Cannot read the file given with --prompt-file");
    expect(() =>
      orchestratorPromptArguments({
        provider: "claude",
        promptFile: "orchestrator.md",
        cwd: root,
        locale: "en",
      }),
    ).toThrow("only with codex and antigravity");
  });
});

describe("runOrchestratorLaunch on Windows", () => {
  async function launchOnWindows(installed: string, args: string[]) {
    const child = Object.assign(new EventEmitter(), { kill: vi.fn(() => true) });
    const spawnProcess = vi.fn(() => child);
    const result = runOrchestratorLaunch(
      {
        command: "claude",
        args,
        cwd: "C:\\ws",
        env: { Path: "C:\\Program Files\\nodejs;C:\\bin", ComSpec: "cmd.exe" },
      },
      spawnProcess as unknown as typeof spawn,
      new EventEmitter(),
      { platform: "win32", exists: (file) => file === installed },
    );
    child.emit("exit", 0, null);
    await result;
    return spawnProcess.mock.calls[0] as unknown as [string, string[], Record<string, unknown>];
  }

  it("starts the npm shim through cmd.exe", async () => {
    const [command, args, options] = await launchOnWindows(
      "C:\\Program Files\\nodejs\\claude.cmd",
      ["--model", "opus"],
    );
    expect(command).toBe("cmd.exe");
    expect(args).toEqual([
      "/d",
      "/s",
      "/c",
      '"C:\\Program^ Files\\nodejs\\claude.cmd ^^^"--model^^^" ^^^"opus^^^""',
    ]);
    expect(options).toMatchObject({ windowsVerbatimArguments: true, stdio: "inherit" });
  });

  it("starts a native executable directly with unescaped arguments", async () => {
    const [command, args, options] = await launchOnWindows("C:\\bin\\claude.exe", [
      "Edit(//c/ws/**)",
    ]);
    expect(command).toBe("C:\\bin\\claude.exe");
    expect(args).toEqual(["Edit(//c/ws/**)"]);
    expect(options).not.toHaveProperty("windowsVerbatimArguments");
  });
});

describe("runOrchestratorLaunch", () => {
  const signals = ["SIGINT", "SIGQUIT", "SIGTERM", "SIGHUP"] as const;

  it("ignores SIGINT and SIGQUIT until the child exits and removes every handler", async () => {
    const { child, spawnProcess, signalProcess, result } = launchTestProcess();
    let resolved: number | undefined;
    void result.then((code) => {
      resolved = code;
    });

    expect(spawnProcess).toHaveBeenCalledWith("provider-cli", ["--interactive"], {
      cwd: "/workspace/project",
      env: { PATH: "/bin" },
      stdio: "inherit",
    });
    for (const signal of signals) expect(signalProcess.listenerCount(signal)).toBe(1);

    signalProcess.emit("SIGINT");
    signalProcess.emit("SIGQUIT");
    await Promise.resolve();

    expect(resolved).toBeUndefined();
    expect(child.kill).not.toHaveBeenCalled();

    child.emit("exit", 23, null);

    await expect(result).resolves.toBe(23);
    for (const signal of signals) expect(signalProcess.listenerCount(signal)).toBe(0);
  });

  it("forwards SIGTERM and SIGHUP and maps the child's signal exit code", async () => {
    const { child, signalProcess, result } = launchTestProcess();
    let resolved: number | undefined;
    void result.then((code) => {
      resolved = code;
    });

    signalProcess.emit("SIGTERM");
    signalProcess.emit("SIGHUP");
    await Promise.resolve();

    expect(child.kill).toHaveBeenNthCalledWith(1, "SIGTERM");
    expect(child.kill).toHaveBeenNthCalledWith(2, "SIGHUP");
    expect(resolved).toBeUndefined();

    child.emit("exit", null, "SIGTERM");

    await expect(result).resolves.toBe(128 + osConstants.signals.SIGTERM);
    for (const signal of signals) expect(signalProcess.listenerCount(signal)).toBe(0);
  });

  it("removes every handler when the child fails to start", async () => {
    const { child, signalProcess, result } = launchTestProcess();

    child.emit("error", new Error("spawn failed"));

    await expect(result).rejects.toThrow("spawn failed");
    for (const signal of signals) expect(signalProcess.listenerCount(signal)).toBe(0);
  });
});
