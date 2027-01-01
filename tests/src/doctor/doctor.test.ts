import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { hashContent } from "../../../src/shared/distributed-files.js";
import { ORCHESTRATOR_NPM_SCRIPTS } from "../../../src/shared/provider-scaffold.js";
import type { SpecDojoConfig } from "../../../src/shared/specdojo-config.js";
import { ensureGitattributes } from "../../../src/shared/specdojo-gitattributes.js";
import { distributedFilesStatus } from "../../../src/update/distributed-status.js";
import { writeFiles, writePackage } from "../update/update-fixture.js";
import {
  d2DoctorChecks,
  distributedFilesDoctorChecks,
  doctorInvocation,
  envFileDoctorChecks,
  formatDoctorReport,
  gitBashDoctorChecks,
  gitattributesDoctorChecks,
  gitForReposDoctorChecks,
  nodePtyDoctorCheck,
  orchestratorScriptDoctorChecks,
  orchestratorScriptProviders,
  runDoctorChecks,
  worktreeBaseDoctorChecks,
  type CommandRunner,
  type DoctorContext,
} from "../../../src/doctor/doctor.js";

describe("worktreeBaseDoctorChecks", () => {
  const base = path.resolve("/srv/repo-worktrees");
  const config = {
    version: 1,
    output_locale: "en",
    projects: { a: { run: { worktree_base: base } }, b: { run: { worktree_base: base } } },
  } as unknown as SpecDojoConfig;
  const probe = (writable: boolean) => ({
    exists: () => true,
    writable: () => writable,
    ownerId: () => 0,
    userId: 1000,
  });

  it("warns once per directory with the cause and the chown command", () => {
    const checks = worktreeBaseDoctorChecks(tmpdir(), config, probe(false));
    expect(checks).toHaveLength(1);
    expect(checks[0]).toMatchObject({ name: "worktree base", status: "warn" });
    expect(checks[0]?.detail).toContain("owned by root");
    expect(checks[0]?.hint).toContain(`sudo chown "$(id -u):$(id -g)" '${base}'`);
  });

  it("shows how to fix it without sudo where the user has no uid, as on Windows", () => {
    const windows = { ...probe(false), userId: undefined };
    const [check] = worktreeBaseDoctorChecks(tmpdir(), config, windows);
    expect(check?.hint).toContain("allow your account to write");
    expect(`${check?.detail} ${check?.hint}`).not.toMatch(/root|sudo|chown/u);
  });

  it("shows nothing for a writable directory or without projects", () => {
    expect(worktreeBaseDoctorChecks(tmpdir(), config, probe(true))).toEqual([]);
    expect(worktreeBaseDoctorChecks(tmpdir(), null, probe(false))).toEqual([]);
  });
});

function context(installed: Record<string, string>, overrides: Partial<DoctorContext> = {}) {
  const run: CommandRunner = (command, args) => {
    if (command === "git" && args[0] === "config") return installed[`git ${args[2]}`];
    return installed[command];
  };
  return {
    run,
    os: "linux",
    cwd: "/home/alice/project",
    insideContainer: false,
    nodeVersion: "22.17.0",
    ...overrides,
  } satisfies DoctorContext;
}

const BASE = {
  git: "git version 2.50.0",
  "git user.name": "Alice",
  "git user.email": "alice@example.com",
  claude: "1.0.0",
};

function status(checks: ReturnType<typeof runDoctorChecks>, name: string) {
  return checks.find((check) => check.name === name)?.status;
}

describe("runDoctorChecks", () => {
  it("passes the local pattern when node, git identity, and an agent CLI are present", () => {
    const checks = runDoctorChecks({}, context(BASE));

    expect(checks.filter((check) => check.status === "missing")).toEqual([]);
    expect(checks.map((check) => check.name)).not.toContain("tmux");
    expect(checks.map((check) => check.name)).not.toContain("docker");
  });

  it("reports an old node and a missing git identity as missing", () => {
    const { "git user.email": _email, ...withoutEmail } = BASE;
    const checks = runDoctorChecks({}, context(withoutEmail, { nodeVersion: "22.16.0" }));

    expect(status(checks, "node")).toBe("missing");
    expect(status(checks, "git user.email")).toBe("missing");
    expect(status(checks, "git user.name")).toBe("ok");
  });

  it("accepts an agy-only installation as an agent CLI", () => {
    const { claude: _claude, ...withoutClaude } = BASE;
    const checks = runDoctorChecks({}, context({ ...withoutClaude, agy: "1.4.12" }));
    expect(status(checks, "agent CLI")).toBe("ok");
    expect(checks.find((check) => check.name === "agent CLI")?.detail).toBe("agy");
  });

  it("requires at least one agent CLI", () => {
    const { claude: _claude, ...withoutAgent } = BASE;
    const checks = runDoctorChecks({}, context(withoutAgent));

    expect(status(checks, "agent CLI")).toBe("missing");
  });

  it("checks tmux with brew as the hint on macOS", () => {
    const checks = runDoctorChecks({ tmux: true }, context(BASE, { os: "macos" }));
    const tmux = checks.find((check) => check.name === "tmux");

    expect(tmux?.status).toBe("missing");
    expect(tmux?.hint).toBe("brew install tmux");
  });

  it("checks docker and the devcontainer CLI outside a container", () => {
    const checks = runDoctorChecks(
      { devcontainer: true, tmux: true },
      context({ ...BASE, docker: "Docker version 28.0.0", tmux: "tmux 3.5a" }),
    );

    expect(status(checks, "docker")).toBe("ok");
    expect(status(checks, "devcontainer CLI")).toBe("missing");
    expect(status(checks, "tmux")).toBe("ok");
  });

  it("only warns about the devcontainer CLI when tmux is not used", () => {
    const checks = runDoctorChecks(
      { devcontainer: true },
      context({ ...BASE, docker: "Docker version 28.0.0" }),
    );

    expect(status(checks, "devcontainer CLI")).toBe("warn");
  });

  it("skips host tools inside the Dev Container", () => {
    const checks = runDoctorChecks(
      { devcontainer: true, tmux: true },
      context(BASE, { insideContainer: true }),
    );

    expect(checks.map((check) => check.name)).not.toContain("docker");
    expect(checks.map((check) => check.name)).not.toContain("tmux");
  });

  it("warns when a WSL repository is on the Windows file system", () => {
    const checks = runDoctorChecks({}, context(BASE, { os: "wsl", cwd: "/mnt/c/work/project" }));

    expect(status(checks, "WSL path")).toBe("warn");
  });
});

describe("agent CLI of the orchestrator scripts", () => {
  const agent = (checks: ReturnType<typeof runDoctorChecks>) =>
    checks.find((check) => check.name === "agent CLI");

  it("reads the providers from the scripts in package.json", () => {
    expect(
      orchestratorScriptProviders({
        scripts: {
          "orch:opus": "specdojo orchestrator launch --provider claude -- --model opus",
          "orch:sonnet": "specdojo orchestrator launch --provider claude -- --model sonnet",
          "orch:agy": "npx specdojo orchestrator launch --provider=antigravity",
          other: "echo --provider codex",
        },
      }),
    ).toEqual(["antigravity", "claude"]);
    expect(
      orchestratorScriptProviders({
        scripts: {
          "orch:opus:attach": "specdojo orchestrator attach --provider claude -- --model opus",
        },
      }),
    ).toEqual(["claude"]);
    expect(orchestratorScriptProviders(undefined)).toEqual([]);
    expect(orchestratorScriptProviders({ scripts: { a: 1 } })).toEqual([]);
  });

  it("is missing when only the CLI of another provider is installed", () => {
    const check = agent(runDoctorChecks({}, context(BASE, { orchestratorProviders: ["codex"] })));

    expect(check?.status).toBe("missing");
    expect(check?.detail).toContain("codex");
    expect(check?.hint).toContain("npm install -g @openai/codex");
  });

  it("shows how to install the Copilot CLI when it is selected but missing", () => {
    const check = agent(runDoctorChecks({}, context(BASE, { orchestratorProviders: ["copilot"] })));

    expect(check?.status).toBe("missing");
    expect(check?.detail).toContain("copilot");
    expect(check?.hint).toContain("npm install -g @github/copilot");
  });

  it("warns when only some of the selected CLIs are installed", () => {
    const check = agent(
      runDoctorChecks({}, context(BASE, { orchestratorProviders: ["claude", "antigravity"] })),
    );

    expect(check?.status).toBe("warn");
    expect(check?.detail).toContain("agy");
    expect(check?.hint).toContain("https://antigravity.google/");
  });

  it("only warns on the host of a Dev Container, where the CLI runs inside the container", () => {
    const check = agent(
      runDoctorChecks({ devcontainer: true }, context(BASE, { orchestratorProviders: ["codex"] })),
    );

    expect(check?.status).toBe("warn");
  });

  it("is ok when every selected CLI is installed", () => {
    const check = agent(runDoctorChecks({}, context(BASE, { orchestratorProviders: ["claude"] })));

    expect(check).toMatchObject({ status: "ok", detail: "claude" });
  });
});

describe("install hints by OS", () => {
  const hint = (os: DoctorContext["os"], name: string, locale?: "ja" | "en") =>
    runDoctorChecks({ tmux: true }, context({}, { os, locale })).find(
      (check) => check.name === name,
    )?.hint;

  it("does not suggest apt on Windows", () => {
    expect(hint("windows", "git")).toContain("https://gitforwindows.org/");
    expect(hint("windows", "tmux")).toContain("WSL");
    expect(`${hint("windows", "git")}${hint("windows", "tmux")}`).not.toContain("apt");
  });

  it("names the package manager as an example on Linux", () => {
    expect(hint("linux", "tmux", "en")).toContain("sudo apt install tmux");
    expect(hint("linux", "tmux", "en")).toContain("package manager of your distribution");
    expect(hint("linux", "tmux", "ja")).toContain("ディストリビューション");
  });
});

describe("doctorInvocation on Windows", () => {
  it("finds a CLI installed as an npm shim that is not in the list of known shims", () => {
    const invocation = doctorInvocation("agy", ["--version"], {
      platform: "win32",
      env: { Path: "C:\\npm", ComSpec: "cmd.exe" },
      exists: (file) => file === "C:\\npm\\agy.cmd",
    });

    expect(invocation.command).toBe("cmd.exe");
    expect(invocation.args.at(-1)).toContain("C:\\npm\\agy.cmd");
  });

  it("starts an executable directly", () => {
    const invocation = doctorInvocation("claude", ["--version"], {
      platform: "win32",
      env: { Path: "C:\\bin" },
      exists: (file) => file === "C:\\bin\\claude.exe",
    });

    expect(invocation).toMatchObject({ command: "C:\\bin\\claude.exe", args: ["--version"] });
  });
});

describe("nodePtyDoctorCheck", () => {
  it("is ok when node-pty can be loaded", async () => {
    const check = await nodePtyDoctorCheck(() => Promise.resolve(() => undefined));
    expect(check).toMatchObject({ name: "node-pty", status: "ok" });
  });

  it("only warns with the fix when node-pty cannot be loaded", async () => {
    const check = await nodePtyDoctorCheck(() => Promise.reject(new Error("Cannot find module")));
    expect(check).toMatchObject({ name: "node-pty", status: "warn" });
    const report = formatDoctorReport([check]);
    expect(report).toContain("npm rebuild node-pty");
    expect(report).toContain("All required prerequisites are in place.");
  });
});

describe("gitBashDoctorChecks", () => {
  const options = { platform: "win32", env: {}, gitExecPath: () => undefined } as const;

  it("requires bash.exe from Git for Windows only on Windows", () => {
    const [check] = gitBashDoctorChecks({ ...options, exists: () => false }, "en");
    expect(check).toMatchObject({ name: "Git Bash", status: "missing" });
    expect(check?.hint).toContain("https://gitforwindows.org/");
    expect(gitBashDoctorChecks({ ...options, platform: "linux" })).toEqual([]);
  });

  it("shows the bash.exe that agent commands use", () => {
    const env = { ProgramFiles: "C:\\Program Files" };
    expect(gitBashDoctorChecks({ ...options, env, exists: () => true })).toEqual([
      { name: "Git Bash", status: "ok", detail: "C:\\Program Files\\Git\\bin\\bash.exe" },
    ]);
  });
});

describe("envFileDoctorChecks", () => {
  let root: string;

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), "specdojo-doctor-env-"));
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it.each(["en", "ja"] as const)("warns with the names but no values (%s)", async (locale) => {
    const lines = [
      "SPECDOJO_PROJECT=fixture-value-1",
      "ANTHROPIC_API_KEY='fixture-value-2'",
      "DATABASE_URL=fixture-value-3",
    ];
    await writeFile(path.join(root, ".env"), `${lines.join("\n")}\n`);

    const checks = envFileDoctorChecks(root, locale);

    expect(checks).toHaveLength(1);
    expect(checks[0]).toMatchObject({ name: ".env", status: "warn" });
    expect(checks[0]?.detail).toMatch(/: SPECDOJO_PROJECT, ANTHROPIC_API_KEY$/u);
    const report = formatDoctorReport(checks, locale);
    expect(report).toContain("All required prerequisites are in place.");
    expect(report).not.toMatch(/fixture-value|DATABASE_URL/u);
  });

  it("shows nothing without .env or when it has only other names", async () => {
    expect(envFileDoctorChecks(root)).toEqual([]);
    await writeFile(path.join(root, ".env"), "DATABASE_URL=a\nMY_SPECDOJO_NAME=b\nPATH=c\n");
    expect(envFileDoctorChecks(root)).toEqual([]);
  });
});

describe("d2DoctorChecks", () => {
  const DOCS_SITE = "node_modules/@specdojo/docs-site/src/d2.mjs";
  const URL = "https://github.com/d2lang/d2/releases/tag/v0.9.0";
  let root: string;

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), "specdojo-doctor-d2-"));
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it.each([
    ["en", undefined, "not found"],
    ["ja", undefined, "見つかりません"],
    ["en", "v0.8.1", "0.8.1 is installed"],
    ["ja", "0.8.1", "0.8.1 が入っています"],
  ] as const)("warns without failing (%s, d2 %s)", async (locale, version, detail) => {
    await writeFiles(root, { [DOCS_SITE]: 'export const D2_VERSION = "0.9.0";\n' });
    const installed: Record<string, string> = version ? { d2: version } : {};

    const checks = d2DoctorChecks(root, context(installed, { locale }));

    expect(checks).toMatchObject([{ name: "D2 CLI", status: "warn" }]);
    expect(checks[0]?.detail).toContain(detail);
    expect(checks[0]?.hint).toContain(URL);
    expect(checks[0]?.hint).not.toContain("install-d2.sh");
    expect(formatDoctorReport(checks, locale)).toContain(
      "All required prerequisites are in place.",
    );
  });

  it("suggests the installer of the Dev Container only inside the container", async () => {
    await writeFiles(root, {
      [DOCS_SITE]: 'export const D2_VERSION = "0.9.0";\n',
      ".devcontainer/install-d2.sh": "",
    });

    const hint = (insideContainer: boolean) =>
      d2DoctorChecks(root, context({}, { insideContainer }))[0]?.hint;

    expect(hint(true)).toContain("bash .devcontainer/install-d2.sh");
    expect(hint(false)).not.toContain("install-d2.sh");
  });

  it("shows nothing with the matching version or without docs-site", async () => {
    expect(d2DoctorChecks(root, context({}))).toEqual([]);
    const source = await readFile("packages/docs-site/src/d2.mjs", "utf8");
    await writeFiles(root, { [DOCS_SITE]: source });
    expect(d2DoctorChecks(root, context({}))).toHaveLength(1);
    expect(d2DoctorChecks(root, context({ d2: "v0.9.0" }))).toEqual([]);
  });
});

describe("checks of repositories set up by an older version", () => {
  const CONFIG = { ".specdojo/specdojo.config.json": "{}\n" };
  const OK = "All required prerequisites are in place.";
  const claude = ORCHESTRATOR_NPM_SCRIPTS.claude;
  const codex = ORCHESTRATOR_NPM_SCRIPTS.codex;
  let root: string;

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), "specdojo-doctor-old-"));
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  describe("gitattributesDoctorChecks", () => {
    it.each(["en", "ja"] as const)("warns without writing when it is missing (%s)", async (l) => {
      await writeFiles(root, CONFIG);

      const checks = gitattributesDoctorChecks(root, l);

      expect(checks).toMatchObject([{ name: ".gitattributes", status: "warn" }]);
      expect(checks[0]?.hint).toContain("npx specdojo config init");
      expect(formatDoctorReport(checks, l)).toContain(OK);
      await expect(readFile(path.join(root, ".gitattributes"))).rejects.toThrow();
    });

    it("names only the lines that config init would add", async () => {
      const content = "* text=auto\n*.cmd text eol=crlf\n";
      await writeFiles(root, { ...CONFIG, ".gitattributes": content });

      const [check] = gitattributesDoctorChecks(root, "en");

      expect(check?.detail).toMatch(/: \*\.bat text eol=crlf, \*\.ps1 text eol=crlf$/u);
      expect(await readFile(path.join(root, ".gitattributes"), "utf8")).toBe(content);
    });

    it("shows nothing with the lines of config init or before init", async () => {
      expect(gitattributesDoctorChecks(root)).toEqual([]);
      await writeFiles(root, CONFIG);
      ensureGitattributes(root, { dryRun: false });
      expect(gitattributesDoctorChecks(root)).toEqual([]);
    });
  });

  describe("orchestratorScriptDoctorChecks", () => {
    const writeScripts = (scripts: unknown) =>
      writeFiles(root, { "package.json": `${JSON.stringify({ scripts }, null, 2)}\n` });

    it.each(["en", "ja"] as const)(
      "shows lines that can replace the old ones as they are (%s)",
      async (locale) => {
        const old = {
          "orch:sol": 'codex -m gpt-5.6-sol "$(cat .specdojo/codex/orchestrator.md)"',
          "orch:opus": "specdojo orchestrator launch --provider claude -- --model opus",
          "orch:luna": 'codex "$(cat .specdojo/codex/orchestrator.md)"',
        };
        await writeScripts(old);
        const before = await readFile(path.join(root, "package.json"), "utf8");

        const checks = orchestratorScriptDoctorChecks(root, locale);

        expect(checks.map(({ name, status }) => [name, status])).toEqual([
          ["orch scripts", "warn"],
          ["orch scripts", "warn"],
        ]);
        expect(checks[0]?.detail).toMatch(/^orch:opus .*--settings/u);
        expect(checks[0]?.hint).toContain("config scaffold --provider claude");
        expect(checks[1]?.detail).toMatch(/^orch:sol, orch:luna .*\$\(cat/u);
        expect(checks[1]?.hint).toContain("config scaffold --provider codex");

        const pasted = before.split("\n").map((line) => {
          const key = /^\s*("orch:[^"]+": )/u.exec(line)?.[1];
          const lines = checks.flatMap((check) => check.hint?.split("\n") ?? []);
          return (key && lines.find((candidate) => candidate.trim().startsWith(key))) || line;
        });
        expect(JSON.parse(pasted.join("\n"))).toEqual({
          scripts: {
            "orch:sol": codex?.["orch:sol"],
            "orch:opus": claude?.["orch:opus"],
            "orch:luna": codex?.["orch:luna"],
          },
        });
        expect(formatDoctorReport(checks, locale)).toContain(OK);
        expect(await readFile(path.join(root, "package.json"), "utf8")).toBe(before);
      },
    );

    it("shows nothing for the current templates", async () => {
      await writeScripts(Object.assign({}, ...Object.values(ORCHESTRATOR_NPM_SCRIPTS)));
      expect(orchestratorScriptDoctorChecks(root)).toEqual([]);
    });

    it("ignores added arguments and names that are not in the templates", async () => {
      await writeScripts({
        "orch:opus": `npx ${claude?.["orch:opus"]} --remote-control`,
        "orch:sonnet":
          "specdojo orchestrator launch --provider claude -- --model haiku --settings=my.json",
        "orch:sol": codex?.["orch:sol"]?.replace("gpt-6.1-sol", "my-model"),
        "orch:codex": 'codex "$(cat .specdojo/codex/orchestrator.md)"',
        "orch:mine": "claude --model opus",
      });
      expect(orchestratorScriptDoctorChecks(root)).toEqual([]);
    });

    it("is skipped when package.json is missing or cannot be read", async () => {
      expect(orchestratorScriptDoctorChecks(root)).toEqual([]);
      for (const content of [
        "{ broken",
        "null",
        '{"scripts":null}',
        '{"scripts":{"orch:sol":1}}',
      ]) {
        await writeFiles(root, { "package.json": content });
        expect(orchestratorScriptDoctorChecks(root)).toEqual([]);
      }
    });
  });
});

describe("gitForReposDoctorChecks", () => {
  const withRepos = {
    projects: {
      "prj-0001": {
        project_base: "docs/ja/projects/prj-0001",
        repos: [{ name: "app", path: "../app" }],
      },
    },
  } as unknown as SpecDojoConfig;
  const withoutRepos = {
    projects: { "prj-0001": { project_base: "docs/ja/projects/prj-0001" } },
  } as unknown as SpecDojoConfig;

  it("reports the required and current versions as missing when a project declares repos", () => {
    const checks = gitForReposDoctorChecks(
      { ...withRepos, output_locale: "en" },
      "git version 2.34.1",
    );

    expect(checks).toMatchObject([
      { name: "git for repos", status: "missing", detail: "2.34.1 (needs >= 2.38)" },
    ]);
    expect(checks[0]?.hint).toContain("needs git 2.38 or later (current: 2.34.1)");
    expect(gitForReposDoctorChecks(withRepos, "git version 2.34.1")[0]?.hint).toContain(
      "git 2.38 以上が要ります（今の版: 2.34.1）",
    );
  });

  it("reports nothing without repos, with a new enough git, or without git", () => {
    expect(gitForReposDoctorChecks(withoutRepos, "git version 2.34.1")).toEqual([]);
    expect(gitForReposDoctorChecks(withRepos, "git version 2.38.0")).toEqual([]);
    expect(gitForReposDoctorChecks(withRepos, undefined)).toEqual([]);
    expect(gitForReposDoctorChecks(null, "git version 2.34.1")).toEqual([]);
  });
});

describe("formatDoctorReport", () => {
  it("prints hints for problems and counts the missing prerequisites", () => {
    const report = formatDoctorReport(
      runDoctorChecks({ tmux: true }, context(BASE, { os: "wsl" })),
    );

    expect(report).toContain("[NG] tmux");
    expect(report).toContain("-> sudo apt install tmux");
    expect(report).toContain("1 required prerequisite(s) are missing.");
  });

  it.each(["en", "ja"] as const)(
    "ends with the setup guide in the output language when something is missing (%s)",
    (locale) => {
      const report = formatDoctorReport(runDoctorChecks({ tmux: true }, context(BASE)), locale);
      const lastLine = report.trimEnd().split("\n").at(-1);

      expect(lastLine).toContain(
        `https://docs.specdojo.org/${locale}/specdojo/guides/environment-setup-guide.html`,
      );
      expect(lastLine).toContain(locale === "ja" ? "環境の準備ガイド" : "Environment Setup Guide");
    },
  );

  it("does not show the setup guide when nothing is missing or there are only warnings", () => {
    const ok = { name: "node", status: "ok", detail: "v22.17.0" } as const;
    const warn = { name: "docker", status: "warn", detail: "not found", hint: "fix" } as const;

    expect(formatDoctorReport([ok], "ja")).toBe(
      "[ok] node  v22.17.0\nAll required prerequisites are in place.\n",
    );
    expect(formatDoctorReport([warn], "ja")).toBe(
      "[!!] docker  not found\n      -> fix\nAll required prerequisites are in place.\n",
    );
  });
});

describe("distributedFilesDoctorChecks", () => {
  let dir = "";

  afterEach(async () => {
    if (dir) await rm(dir, { recursive: true, force: true });
    dir = "";
  });

  it("reports nothing when the distributed files match", () => {
    expect(
      distributedFilesDoctorChecks(
        { candidates: [], unchanged: 0, edited: 0, unknown: 0 },
        "0.19.0",
      ),
    ).toEqual([]);
  });

  it("warns in one line with the counts by origin", async () => {
    dir = await mkdtemp(path.join(tmpdir(), "specdojo-doctor-"));
    const packageRoot = await writePackage(path.join(dir, "pkg"), "0.19.0", {
      "claude/agents/specdojo-orchestrator.md": "agent v2\n",
      "claude/rules/markdown.md": "rules v2\n",
      "agent-skills/specdojo-onboarding/SKILL.md": "onboarding v2\n",
      // 手元にも記録にも無い、新しく配るファイル（数える）。
      "agent-skills/specdojo-commit-message/SKILL.md": "commit message\n",
      // 記録があるのに手元に無い、利用者が消したファイル（数えない）。
      "agent-skills/specdojo-register/SKILL.md": "register\n",
    });
    const repoRoot = path.join(dir, "repo");
    await writeFiles(repoRoot, {
      ".claude/agents/specdojo-orchestrator.md": "agent v1\n",
      ".claude/rules/markdown.md": "rules v1 edited\n",
      ".agents/skills/specdojo-onboarding/SKILL.md": "onboarding v1\n",
      ".specdojo/distributed-files.json": `${JSON.stringify({
        version: 1,
        files: {
          ".claude/agents/specdojo-orchestrator.md": {
            sha256: hashContent("agent v1\n"),
            specdojo_version: "0.18.0",
          },
          ".claude/rules/markdown.md": {
            sha256: hashContent("rules v1\n"),
            specdojo_version: "0.18.0",
          },
          ".agents/skills/specdojo-register/SKILL.md": {
            sha256: hashContent("register\n"),
            specdojo_version: "0.18.0",
          },
        },
      })}\n`,
    });

    const status = await distributedFilesStatus(repoRoot, packageRoot);
    const checks = distributedFilesDoctorChecks(status, "0.19.0");
    expect(status.added).toBe(1);

    expect(checks).toEqual([
      {
        name: "distributed files",
        status: "warn",
        detail:
          "4 file(s) differ from specdojo 0.19.0 or are missing (1 unchanged since distributed, 1 edited locally, 1 new and not yet added, 1 of unknown origin)",
        hint: "npx specdojo update --files-only --apply-unmodified updates the unchanged copies and adds the new files; npx specdojo update --files-only reviews each file",
      },
    ]);
    expect(formatDoctorReport(checks)).toContain("All required prerequisites are in place.");
  });
});
