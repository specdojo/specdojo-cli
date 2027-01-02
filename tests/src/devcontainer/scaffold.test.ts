import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  devcontainerWorktreeBase,
  extractPublishedPorts,
  generateSshConfigSample,
  runDevcontainerScaffold,
} from "../../../src/devcontainer/scaffold.js";
import { OPEN_DOCS_APP_PORT } from "../../../src/devcontainer/host-port.js";
import * as fs from "node:fs";
import * as fsPromises from "node:fs/promises";
import { spawnSync } from "node:child_process";
import * as os from "node:os";
import * as path from "node:path";

vi.mock("node:fs");
vi.mock("node:fs/promises");

describe("devcontainerWorktreeBase", () => {
  const withRun = (run?: object) => ({ current_project: "p", projects: { p: { run } } });

  it.each<[string, unknown, string]>([
    ["no config", undefined, "../repo-worktrees"],
    ["no project", { projects: {} }, "../repo-worktrees"],
    ["a project without worktree_base", withRun(), "../worktrees"],
    ["a configured worktree_base", withRun({ worktree_base: "../wt" }), "../wt"],
  ])("picks the directory for %s", (_name, config, expected) => {
    expect(devcontainerWorktreeBase(config, "/workspaces/app1-workspace/repo")).toBe(expected);
  });
});

describe("runDevcontainerScaffold", () => {
  const packageRoot = "/pkg";
  const repoRoot = "/workspaces/app1-workspace/repo";
  const stdoutWrite = vi.spyOn(process.stdout, "write");
  const existsSyncMock = vi.mocked(fs.existsSync);
  const readFileMock = vi.mocked(fsPromises.readFile);
  const writeFileMock = vi.mocked(fsPromises.writeFile);

  function findWriteCall(fileName: string) {
    const call = writeFileMock.mock.calls.find(([file]) => String(file).endsWith(fileName));
    expect(call).toBeDefined();
    if (!call) throw new Error(`writeFile call not found: ${fileName}`);
    return call;
  }

  function bashHomePath(home: string): string {
    // Git Bash converts HOME to its own POSIX path (for example /tmp/...), unlike node:path.
    const result = spawnSync("bash", ["-c", 'printf "%s" "$HOME"'], {
      encoding: "utf8",
      env: { ...process.env, HOME: home },
    });
    expect(result.status, result.stderr).toBe(0);
    return result.stdout;
  }

  beforeEach(() => {
    vi.resetAllMocks();
    stdoutWrite.mockImplementation(() => true);
    existsSyncMock.mockImplementation((p) => {
      const file = String(p);
      if (file.includes(".devcontainer")) return false; // not exists in repo
      if (file.includes("templates")) return true; // template exists
      return false;
    });

    readFileMock.mockImplementation(async (p) => {
      const file = String(p);
      if (file.endsWith("devcontainer.json")) {
        return Promise.resolve(
          JSON.stringify({
            workspaceMount:
              "source=${localWorkspaceFolder}/..,target=/workspaces/__SPECDOJO_WORKSPACE_NAME__,type=bind,consistency=cached",
            workspaceFolder:
              "/workspaces/__SPECDOJO_WORKSPACE_NAME__/${localWorkspaceFolderBasename}",
            shutdownAction: "none",
            features: {},
            mounts: ["source=specdojo-git,target=/home/node/.config/git,type=volume"],
            containerEnv: {},
            postCreateCommand: "bash .devcontainer/post-create.sh",
            postStartCommand: "bash .devcontainer/post-start.sh",
            postAttachCommand: "bash .devcontainer/kill-stale-vscode.sh",
          }),
        );
      }
      if (file.endsWith("post-create.sh")) {
        return Promise.resolve("npm install");
      }
      if (file.endsWith("init.el")) {
        return Promise.resolve(";;; bundled Emacs defaults");
      }
      if (file.endsWith("vimrc")) {
        return Promise.resolve("set number\n");
      }
      if (file.endsWith("tmux.conf")) {
        return Promise.resolve(
          `# Enable mouse interactions, including scrolling through pane history with the wheel.\nset -g mouse on\nset -g set-clipboard on\n\nset -g default-terminal "tmux-256color"\nset -as terminal-overrides ',*:Tc'\n`,
        );
      }
      if (file.endsWith("specdojo-tmux.sh.sample")) {
        return Promise.resolve("#!/usr/bin/env bash\necho sample");
      }
      return Promise.resolve("");
    });
  });

  it("should not overwrite existing .devcontainer by default", async () => {
    existsSyncMock.mockReturnValue(true); // .devcontainer exists

    await runDevcontainerScaffold({
      packageRoot,
      repoRoot,
      providers: [],
      editors: [],
      ollama: false,
      cron: false,
      tmux: false,
      force: false,
      dryRun: false,
    });

    expect(stdoutWrite).toHaveBeenCalledWith(expect.stringContaining("Skipped (already exists)"));
    expect(writeFileMock).not.toHaveBeenCalled();
  });

  it("should overwrite existing .devcontainer if force is true", async () => {
    existsSyncMock.mockReturnValue(true); // .devcontainer exists

    await runDevcontainerScaffold({
      packageRoot,
      repoRoot,
      providers: [],
      editors: [],
      ollama: false,
      cron: false,
      tmux: false,
      force: true,
      dryRun: false,
    });

    // 配った写しの記録（.specdojo/distributed-files.json）の書き込みは数えない。
    const scaffolded = writeFileMock.mock.calls
      .map((call) => String(call[0]))
      .filter((target) => !target.endsWith("distributed-files.json"));
    expect(scaffolded).toHaveLength(8);
  });

  it.each<[string, object, unknown]>([
    ["adds TZ to containerEnv", { containerEnv: { A: "1" } }, { A: "1", TZ: "Asia/Tokyo" }],
    ["creates a missing containerEnv", {}, { TZ: "Asia/Tokyo" }],
    ["leaves a string containerEnv as it is", { containerEnv: "A=1" }, "A=1"],
    ["leaves an array containerEnv as it is", { containerEnv: ["A=1"] }, ["A=1"]],
  ])("%s when a time zone is given", async (_name, template, expected) => {
    readFileMock.mockImplementation(async (p) =>
      String(p).endsWith("devcontainer.json") ? JSON.stringify({ mounts: [], ...template }) : "",
    );

    await runDevcontainerScaffold({
      packageRoot,
      repoRoot,
      timeZone: "Asia/Tokyo",
      providers: [],
      editors: [],
      ollama: false,
      cron: false,
      tmux: false,
      force: false,
      dryRun: false,
    });

    const written = JSON.parse(String(findWriteCall("devcontainer.json")[1]));
    expect(written.containerEnv).toEqual(expected);
  });

  it("should only report planned files in dry-run mode", async () => {
    await runDevcontainerScaffold({
      packageRoot,
      repoRoot,
      providers: [],
      editors: [],
      ollama: false,
      cron: false,
      tmux: false,
      force: false,
      dryRun: true,
    });

    expect(stdoutWrite).toHaveBeenCalledWith(
      expect.stringContaining("[dry-run] would write: .devcontainer/devcontainer.json"),
    );
    expect(stdoutWrite).toHaveBeenCalledWith(
      expect.stringContaining("[dry-run] would write: .devcontainer/post-create.sh"),
    );
    expect(stdoutWrite).toHaveBeenCalledWith(
      expect.stringContaining(
        "[dry-run] would write: .devcontainer/remote-host/specdojo-tmux.sh.sample",
      ),
    );
    expect(stdoutWrite).toHaveBeenCalledWith(
      expect.stringContaining("[dry-run] would write: .devcontainer/remote-host/ssh-config.sample"),
    );
    expect(writeFileMock).not.toHaveBeenCalled();
  });

  it("should generate json and sh for basic setup", async () => {
    await runDevcontainerScaffold({
      packageRoot,
      repoRoot,
      providers: [],
      editors: [],
      ollama: false,
      cron: false,
      tmux: false,
      force: false,
      dryRun: false,
    });

    expect(writeFileMock).toHaveBeenCalledTimes(8);
    const jsonCall = findWriteCall("devcontainer.json");
    const json = JSON.parse(String(jsonCall[1]));
    expect(json.workspaceMount).toBe(
      "source=${localWorkspaceFolder}/..,target=/workspaces/app1-workspace,type=bind,consistency=cached",
    );
    expect(json.workspaceFolder).toBe("/workspaces/app1-workspace/${localWorkspaceFolderBasename}");
    expect(json.shutdownAction).toBe("none");
    expect(json.features).not.toHaveProperty(
      "ghcr.io/rocker-org/devcontainer-features/apt-packages:1",
    );
    expect(json.mounts).toContain(
      "source=repo-specdojo-git,target=/home/node/.config/git,type=volume",
    );
    expect(json.mounts).not.toContain(
      "source=repo-specdojo-gh,target=/home/node/.config/gh,type=volume",
    );
    expect(json.remoteEnv).toEqual({
      PATH: "/home/node/.local/bin:${containerEnv:PATH}",
    });
  });

  it("puts the default worktree_base and node_modules on repository-prefixed named volumes", async () => {
    await runDevcontainerScaffold({
      packageRoot,
      repoRoot,
      providers: [],
      editors: [],
      ollama: false,
      cron: false,
      tmux: false,
      force: false,
      dryRun: false,
    });

    const json = JSON.parse(String(findWriteCall("devcontainer.json")[1]));
    expect(json.mounts).toEqual(
      expect.arrayContaining([
        "source=repo-specdojo-worktrees,target=/workspaces/app1-workspace/repo-worktrees,type=volume",
        "source=repo-specdojo-node-modules,target=/workspaces/app1-workspace/${localWorkspaceFolderBasename}/node_modules,type=volume",
      ]),
    );
  });

  it("mounts the configured worktree_base and passes its container path to post-create.sh", async () => {
    readFileMock.mockImplementation(async (p) => {
      const file = String(p);
      if (file.endsWith("devcontainer.json")) {
        return JSON.stringify({ features: {}, mounts: [], containerEnv: {} });
      }
      if (file.endsWith("post-create.sh")) return 'WORKTREE_DIR="__SPECDOJO_WORKTREE_DIR__"\n';
      return "";
    });

    await runDevcontainerScaffold({
      packageRoot,
      repoRoot,
      worktreeBase: "../repo-worktrees",
      providers: [],
      editors: [],
      ollama: false,
      cron: false,
      tmux: false,
      force: false,
      dryRun: false,
    });

    const json = JSON.parse(String(findWriteCall("devcontainer.json")[1]));
    expect(json.mounts).toContain(
      "source=repo-specdojo-worktrees,target=/workspaces/app1-workspace/repo-worktrees,type=volume",
    );
    expect(String(findWriteCall("post-create.sh")[1])).toBe(
      'WORKTREE_DIR="/workspaces/app1-workspace/repo-worktrees"\n',
    );
  });

  it.each(["/srv/worktrees", "../../outside"])(
    "does not put worktree_base %s on a volume when it is outside the mounted workspace parent",
    async (worktreeBase) => {
      readFileMock.mockImplementation(async (p) => {
        const file = String(p);
        if (file.endsWith("devcontainer.json")) {
          return JSON.stringify({ features: {}, mounts: [], containerEnv: {} });
        }
        if (file.endsWith("post-create.sh")) return 'WORKTREE_DIR="__SPECDOJO_WORKTREE_DIR__"\n';
        return "";
      });

      await runDevcontainerScaffold({
        packageRoot,
        repoRoot,
        worktreeBase,
        providers: [],
        editors: [],
        ollama: false,
        cron: false,
        tmux: false,
        force: false,
        dryRun: false,
      });

      const json = JSON.parse(String(findWriteCall("devcontainer.json")[1]));
      expect(json.mounts.some((mount: string) => mount.includes("-specdojo-worktrees,"))).toBe(
        false,
      );
      expect(String(findWriteCall("post-create.sh")[1])).toBe('WORKTREE_DIR=""\n');
      expect(json).not.toHaveProperty("initializeCommand");
      expect(stdoutWrite).toHaveBeenCalledWith(
        expect.stringContaining(`Warning: worktree_base ${worktreeBase} is not under`),
      );
    },
  );

  it("reads worktree_base of the current project from the repository config", async () => {
    existsSyncMock.mockImplementation((p) => {
      const file = String(p);
      if (file.endsWith(path.join(".specdojo", "specdojo.config.json"))) return true;
      return file.includes("templates");
    });
    readFileMock.mockImplementation(async (p) => {
      const file = String(p);
      if (file.endsWith("specdojo.config.json")) {
        return JSON.stringify({
          current_project: "prj-0001",
          projects: { "prj-0001": { run: { worktree_base: "../shared-worktrees" } } },
        });
      }
      if (file.endsWith("devcontainer.json")) {
        return JSON.stringify({ features: {}, mounts: [], containerEnv: {} });
      }
      return "";
    });

    await runDevcontainerScaffold({
      packageRoot,
      repoRoot,
      providers: [],
      editors: [],
      ollama: false,
      cron: false,
      tmux: false,
      force: false,
      dryRun: false,
    });

    const json = JSON.parse(String(findWriteCall("devcontainer.json")[1]));
    expect(json.mounts).toContain(
      "source=repo-specdojo-worktrees,target=/workspaces/app1-workspace/shared-worktrees,type=volume",
    );
  });

  it("inserts provider installers before the workspace volume and dependency step", async () => {
    readFileMock.mockImplementation(async (p) => {
      const file = String(p);
      if (file.endsWith("devcontainer.json")) {
        return JSON.stringify({ features: {}, mounts: [], containerEnv: {} });
      }
      if (file.endsWith("post-create.sh")) {
        return "git config --global core.autocrlf input\n\n# Workspace volumes and dependencies.\nnpm ci\n";
      }
      return "";
    });

    await runDevcontainerScaffold({
      packageRoot,
      repoRoot,
      providers: ["claude"],
      editors: [],
      ollama: false,
      cron: false,
      tmux: false,
      force: false,
      dryRun: false,
    });

    const script = String(findWriteCall("post-create.sh")[1]);
    const installer = script.indexOf("https://claude.ai/install.sh");
    expect(installer).toBeGreaterThan(script.indexOf("core.autocrlf"));
    expect(installer).toBeLessThan(script.indexOf("# Workspace volumes and dependencies."));
  });

  it.each([
    {
      name: "no preset",
      preset: undefined,
      aptPackages: [],
      recommended: false,
      ollama: false,
      cron: false,
    },
    {
      name: "minimal",
      preset: "minimal",
      aptPackages: [],
      recommended: false,
      ollama: false,
      cron: false,
    },
    {
      name: "recommended",
      preset: "recommended",
      aptPackages: [
        "gh",
        "ripgrep",
        "fd-find",
        "fzf",
        "yq",
        "shellcheck",
        "shfmt",
        "tmux",
        "emacs-nox",
        "vim-nox",
      ],
      recommended: true,
      ollama: false,
      cron: false,
    },
    {
      name: "full",
      preset: "full",
      aptPackages: [
        "gh",
        "ripgrep",
        "fd-find",
        "fzf",
        "yq",
        "shellcheck",
        "shfmt",
        "tmux",
        "cron",
        "emacs-nox",
        "vim-nox",
      ],
      recommended: true,
      ollama: true,
      cron: true,
    },
  ] as const)(
    "should apply the $name preset feature set",
    async ({ preset, aptPackages, recommended, ollama, cron }) => {
      await runDevcontainerScaffold({
        packageRoot,
        repoRoot,
        preset,
        providers: ["codex"],
        editors: [],
        ollama: false,
        cron: false,
        tmux: false,
        force: false,
        dryRun: false,
      });

      const json = JSON.parse(String(findWriteCall("devcontainer.json")[1]));
      const aptFeature = json.features["ghcr.io/rocker-org/devcontainer-features/apt-packages:1"];
      expect(aptFeature?.packages?.split(",") ?? []).toEqual(aptPackages);
      expect(json.customizations?.vscode?.extensions?.length > 0).toBe(recommended);
      expect(json.customizations?.vscode?.extensions ?? []).not.toContain("antfu.slidev");
      expect(json.containerEnv.OLLAMA_BASE_URL !== undefined).toBe(ollama);
      expect(json.containerEnv.LOCAL_OPENAI_BASE_URL !== undefined).toBe(ollama);
      expect(json.postAttachCommand.includes("ensure-cron.sh")).toBe(cron);
      expect(
        json.mounts.includes("source=repo-specdojo-gh,target=/home/node/.config/gh,type=volume"),
      ).toBe(recommended);

      if (recommended) {
        const extensions = JSON.parse(String(findWriteCall("extensions.json")[1]));
        expect(extensions.recommendations).not.toContain("antfu.slidev");
      }
      expect(
        writeFileMock.mock.calls.some(([file]) => String(file).endsWith("extensions.json")),
      ).toBe(recommended);

      const script = String(findWriteCall("post-create.sh")[1]);
      expect(script.includes("/usr/local/bin/fd")).toBe(recommended);
      expect(writeFileMock.mock.calls.some(([file]) => String(file).endsWith("tmux.conf"))).toBe(
        recommended,
      );
      expect(script.includes("tmux.conf")).toBe(recommended);
    },
  );

  it("should mount the workspace parent and trust its repositories and worktrees", async () => {
    const actualFs = await vi.importActual<typeof fs>("node:fs");
    const devcontainerTemplate = actualFs.readFileSync(
      path.join(process.cwd(), "templates/devcontainer/devcontainer.json"),
      "utf8",
    );
    const postCreateTemplate = actualFs.readFileSync(
      path.join(process.cwd(), "templates/devcontainer/post-create.sh"),
      "utf8",
    );
    expect(devcontainerTemplate).toContain("/workspaces/__SPECDOJO_WORKSPACE_NAME__");
    readFileMock.mockImplementation(async (p) => {
      const file = String(p);
      if (file.endsWith("devcontainer.json")) {
        return Promise.resolve(devcontainerTemplate);
      }
      if (file.endsWith("post-create.sh")) return Promise.resolve(postCreateTemplate);
      if (file.endsWith("specdojo-tmux.sh.sample")) {
        return Promise.resolve("#!/usr/bin/env bash\necho sample");
      }
      return Promise.resolve("");
    });

    await runDevcontainerScaffold({
      packageRoot,
      repoRoot,
      providers: [],
      editors: [],
      ollama: false,
      cron: false,
      tmux: false,
      force: false,
      dryRun: false,
    });

    const json = JSON.parse(String(findWriteCall("devcontainer.json")[1]));
    expect(json.workspaceMount).toBe(
      "source=${localWorkspaceFolder}/..,target=/workspaces/app1-workspace,type=bind,consistency=cached",
    );
    expect(json.workspaceFolder).toBe("/workspaces/app1-workspace/${localWorkspaceFolderBasename}");
    expect(json.containerEnv.SPECDOJO_DEVCONTAINER_DIR).toBe(
      "/workspaces/app1-workspace/${localWorkspaceFolderBasename}/.devcontainer",
    );
    expect(json.shutdownAction).toBe("none");
    const script = String(findWriteCall("post-create.sh")[1]);
    expect(script).toContain('WORKSPACE_PARENT="$(dirname "$WORKSPACE_DIR")"');
    expect(script).toContain('SAFE_DIRECTORY_SCOPE="${WORKSPACE_PARENT}/*"');
    expect(script).toContain('"$WORKSPACE_DIR" "$SAFE_DIRECTORY_SCOPE"');
    expect(script).toContain('git config --global --add safe.directory "$SAFE_DIRECTORY_SCOPE"');
    expect(script).toContain('bash "${SCRIPT_DIR}/prepare-agent-dirs.sh"');
    expect(script).toContain('mkdir -p "${HOME}/.local/bin"');
    expect(script).toContain('export PATH="${HOME}/.local/bin:${PATH}"');
  });

  it("restores mount parent ownership non-recursively and creates ~/.local/bin before installers", async () => {
    const actualFs = await vi.importActual<typeof fs>("node:fs");
    const postCreateTemplate = actualFs.readFileSync(
      path.join(process.cwd(), "templates/devcontainer/post-create.sh"),
      "utf8",
    );
    readFileMock.mockImplementation(async (p) => {
      const file = String(p);
      if (file.endsWith("devcontainer.json")) {
        return Promise.resolve(
          JSON.stringify({
            workspaceMount:
              "source=${localWorkspaceFolder}/..,target=/workspaces/__SPECDOJO_WORKSPACE_NAME__,type=bind,consistency=cached",
            workspaceFolder:
              "/workspaces/__SPECDOJO_WORKSPACE_NAME__/${localWorkspaceFolderBasename}",
            shutdownAction: "none",
            features: {},
            mounts: [],
            containerEnv: {},
            postCreateCommand: "bash .devcontainer/post-create.sh",
            postStartCommand: "bash .devcontainer/post-start.sh",
            postAttachCommand: "bash .devcontainer/kill-stale-vscode.sh",
          }),
        );
      }
      if (file.endsWith("post-create.sh")) return Promise.resolve(postCreateTemplate);
      if (file.endsWith("specdojo-tmux.sh.sample")) {
        return Promise.resolve("#!/usr/bin/env bash\necho sample");
      }
      return Promise.resolve("");
    });

    await runDevcontainerScaffold({
      packageRoot,
      repoRoot,
      providers: ["claude"],
      editors: [],
      ollama: false,
      cron: false,
      tmux: false,
      force: false,
      dryRun: false,
    });

    const script = String(findWriteCall("post-create.sh")[1]);
    expect(script).toContain('bash "${SCRIPT_DIR}/prepare-agent-dirs.sh"');
    expect(script).toContain('mkdir -p "${HOME}/.local/bin"');
    expect(script).toContain('export PATH="${HOME}/.local/bin:${PATH}"');

    const mkdirIndex = script.indexOf('mkdir -p "${HOME}/.local/bin"');
    const installerIndex = script.indexOf("https://claude.ai/install.sh");
    expect(mkdirIndex).toBeGreaterThan(-1);
    expect(installerIndex).toBeGreaterThan(mkdirIndex);
  });

  it("should add tmux and cron features", async () => {
    await runDevcontainerScaffold({
      packageRoot,
      repoRoot,
      providers: [],
      editors: [],
      ollama: false,
      cron: true,
      tmux: true,
      force: false,
      dryRun: false,
    });

    const jsonCall = findWriteCall("devcontainer.json");
    const json = JSON.parse(String(jsonCall[1]));
    expect(
      json.features["ghcr.io/rocker-org/devcontainer-features/apt-packages:1"].packages,
    ).toContain("tmux");
    expect(
      json.features["ghcr.io/rocker-org/devcontainer-features/apt-packages:1"].packages,
    ).toContain("cron");
    expect(json.postAttachCommand).toBe(
      'bash "$SPECDOJO_DEVCONTAINER_DIR/ensure-cron.sh" && bash "$SPECDOJO_DEVCONTAINER_DIR/kill-stale-vscode.sh"',
    );
  });

  it("should generate tmux.conf and post-create.sh linking logic when tmux is requested", async () => {
    await runDevcontainerScaffold({
      packageRoot,
      repoRoot,
      providers: [],
      editors: [],
      ollama: false,
      cron: false,
      tmux: true,
      force: false,
      dryRun: false,
    });

    const tmuxCall = findWriteCall("tmux.conf");
    expect(String(tmuxCall[0])).toBe(path.join(repoRoot, ".devcontainer", "tmux.conf"));
    const tmuxContent = String(tmuxCall[1]);
    expect(tmuxContent).toContain("set -g mouse on");
    expect(tmuxContent).toContain("set -g set-clipboard on");
    expect(tmuxContent).toContain('set -g default-terminal "tmux-256color"');
    expect(tmuxContent).toContain("set -as terminal-overrides ',*:Tc'");

    const shCall = findWriteCall("post-create.sh");
    const script = String(shCall[1]);
    expect(script).toContain('SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"');
    expect(script).toContain('[ -f "${SCRIPT_DIR}/tmux.conf" ]');
    expect(script).toContain('[ ! -e "$HOME/.tmux.conf" ] || [ -L "$HOME/.tmux.conf" ]');
    expect(script).toContain('ln -sfn "${SCRIPT_DIR}/tmux.conf" "$HOME/.tmux.conf"');

    expect(findWriteCall("post-start.sh")).toBeDefined();
    const json = JSON.parse(String(findWriteCall("devcontainer.json")[1]));
    expect(json.postStartCommand).toBe("bash .devcontainer/post-start.sh");
  });

  it("should not generate tmux.conf or linking logic when tmux is not requested", async () => {
    await runDevcontainerScaffold({
      packageRoot,
      repoRoot,
      preset: "minimal",
      providers: [],
      editors: [],
      ollama: false,
      cron: false,
      tmux: false,
      force: false,
      dryRun: false,
    });

    expect(writeFileMock.mock.calls.some(([file]) => String(file).endsWith("tmux.conf"))).toBe(
      false,
    );
    const shCall = findWriteCall("post-create.sh");
    expect(String(shCall[1])).not.toContain("tmux.conf");
    expect(String(shCall[1])).not.toContain(".tmux.conf");
  });

  it("should report tmux.conf in dry-run mode when tmux is requested", async () => {
    await runDevcontainerScaffold({
      packageRoot,
      repoRoot,
      providers: [],
      editors: [],
      ollama: false,
      cron: false,
      tmux: true,
      force: false,
      dryRun: true,
    });

    expect(stdoutWrite).toHaveBeenCalledWith(
      expect.stringContaining("[dry-run] would write: .devcontainer/tmux.conf"),
    );
    expect(writeFileMock).not.toHaveBeenCalled();
  });

  // post-create.sh は Dev Container（Linux）の中で symlink を作り、偽の npm を実行ビットで PATH に置く。
  // Windows の Git Bash では ln -s が既定でコピーになり、PATH の区切りも違うため外す。
  it.skipIf(process.platform === "win32")(
    "should link tmux.conf to ~/.tmux.conf in post-create.sh only when missing or a symlink",
    async () => {
      await runDevcontainerScaffold({
        packageRoot,
        repoRoot,
        providers: [],
        editors: [],
        ollama: false,
        cron: false,
        tmux: true,
        force: false,
        dryRun: false,
      });

      const script = String(findWriteCall("post-create.sh")[1]);
      const actualFs = await vi.importActual<typeof fs>("node:fs");
      const temporaryRoot = actualFs.mkdtempSync(path.join(os.tmpdir(), "specdojo-tmux-home-"));
      const fakeBin = path.join(temporaryRoot, "bin");
      actualFs.mkdirSync(fakeBin);
      actualFs.writeFileSync(path.join(fakeBin, "npm"), "#!/usr/bin/env bash\nexit 0\n", {
        mode: 0o755,
      });

      const cases = [
        {
          name: "empty home",
          prepare: (_home: string) => undefined,
          hasBundledConf: true,
          expectLinked: true,
        },
        {
          name: "existing symlink",
          prepare: (home: string) => {
            const dummyTarget = path.join(home, "other-tmux.conf");
            actualFs.writeFileSync(dummyTarget, "dummy");
            actualFs.symlinkSync(dummyTarget, path.join(home, ".tmux.conf"));
          },
          hasBundledConf: true,
          expectLinked: true,
        },
        {
          name: "existing regular file",
          prepare: (home: string) => {
            actualFs.writeFileSync(path.join(home, ".tmux.conf"), "user regular tmux config");
          },
          hasBundledConf: true,
          expectLinked: false,
        },
        {
          name: "missing bundled tmux.conf",
          prepare: (_home: string) => undefined,
          hasBundledConf: false,
          expectLinked: false,
        },
      ];

      try {
        for (const testCase of cases) {
          const home = path.join(temporaryRoot, testCase.name.replaceAll(" ", "-"));
          const workspace = path.join(home, "workspace");
          const devcontainerDir = path.join(workspace, ".devcontainer");
          actualFs.mkdirSync(devcontainerDir, { recursive: true });
          const bundledContent = "set -g mouse on\n";
          if (testCase.hasBundledConf) {
            actualFs.writeFileSync(path.join(devcontainerDir, "tmux.conf"), bundledContent);
          }
          testCase.prepare(home);

          const postCreatePath = path.join(devcontainerDir, "post-create.sh");
          actualFs.writeFileSync(
            postCreatePath,
            `#!/usr/bin/env bash\nset -euo pipefail\n${script}`,
            { mode: 0o755 },
          );

          const result = spawnSync("bash", [postCreatePath], {
            cwd: workspace,
            encoding: "utf8",
            env: { ...process.env, HOME: home, PATH: `${fakeBin}:${process.env.PATH ?? ""}` },
          });

          expect(result.status, `${testCase.name}: ${result.stderr}`).toBe(0);
          const targetPath = path.join(home, ".tmux.conf");
          if (testCase.expectLinked) {
            const lstat = actualFs.lstatSync(targetPath);
            expect(lstat.isSymbolicLink(), `${testCase.name} should be a symbolic link`).toBe(true);
            const linkTarget = actualFs.readlinkSync(targetPath);
            expect(linkTarget).toBe(path.join(devcontainerDir, "tmux.conf"));
          } else if (testCase.name === "existing regular file") {
            const lstat = actualFs.lstatSync(targetPath);
            expect(lstat.isSymbolicLink(), `${testCase.name} should not be a symbolic link`).toBe(
              false,
            );
            expect(actualFs.readFileSync(targetPath, "utf8")).toBe("user regular tmux config");
          } else {
            expect(actualFs.existsSync(targetPath)).toBe(false);
          }
        }
      } finally {
        actualFs.rmSync(temporaryRoot, { recursive: true, force: true });
      }
    },
  );

  it("should pass shellcheck on post-create.sh link handling when tmux is enabled", async () => {
    await runDevcontainerScaffold({
      packageRoot,
      repoRoot,
      providers: [],
      editors: [],
      ollama: false,
      cron: false,
      tmux: true,
      force: false,
      dryRun: false,
    });

    const script = String(findWriteCall("post-create.sh")[1]);
    const fullScript = `#!/usr/bin/env bash\nset -euo pipefail\n${script}\n`;
    const result = spawnSync("shellcheck", ["-s", "bash", "-"], {
      input: fullScript,
      encoding: "utf8",
    });
    if (result.error && "code" in result.error && result.error.code === "ENOENT") return;
    expect(result.status, result.stderr || result.stdout).toBe(0);
  });

  it("should add ollama env", async () => {
    await runDevcontainerScaffold({
      packageRoot,
      repoRoot,
      providers: [],
      editors: [],
      ollama: true,
      cron: false,
      tmux: false,
      force: false,
      dryRun: false,
    });

    const jsonCall = findWriteCall("devcontainer.json");
    const json = JSON.parse(String(jsonCall[1]));
    expect(json.containerEnv["OLLAMA_BASE_URL"]).toBe("http://host.docker.internal:11434");
  });

  it("should add provider specific setups", async () => {
    await runDevcontainerScaffold({
      packageRoot,
      repoRoot,
      providers: ["claude", "codex", "opencode"],
      editors: [],
      ollama: false,
      cron: false,
      tmux: false,
      force: false,
      dryRun: false,
    });

    const jsonCall = findWriteCall("devcontainer.json");
    const json = JSON.parse(String(jsonCall[1]));
    expect(json.mounts).toContain(
      "source=repo-specdojo-claude,target=/home/node/.claude,type=volume",
    );
    expect(json.mounts).toContain(
      "source=repo-specdojo-codex,target=/home/node/.codex,type=volume",
    );
    expect(json.mounts).toContain(
      "source=repo-specdojo-opencode,target=/home/node/.config/opencode,type=volume",
    );
    expect(json.mounts).toContain(
      "source=repo-specdojo-opencode-data,target=/home/node/.local/share/opencode,type=volume",
    );
    expect(json.runArgs).toEqual(["--security-opt=seccomp=unconfined"]);

    const shCall = findWriteCall("post-create.sh");
    expect(shCall[1]).toContain("curl -fsSL https://claude.ai/install.sh");
    expect(shCall[1]).toContain(
      "dpkg-query -W -f='${Status}' bubblewrap 2>/dev/null | grep -qx 'install ok installed'",
    );
    expect(shCall[1]).toContain("if ! sudo apt-get remove -y bubblewrap; then");
    expect(shCall[1]).toContain(
      "Warning: Failed to remove system bubblewrap; Codex sandbox may not start.",
    );
    expect(shCall[1]).toContain("curl -fsSL https://chatgpt.com/codex/install.sh");
    expect(shCall[1]).toContain("sudo npm install -g @openai/codex@latest");
    expect(shCall[1]).toContain("sudo npm install -g opencode-ai@latest");
    expect(shCall[1]).not.toContain("antigravity.google/cli/install.sh");
  });

  it("installs Antigravity with persistent configuration only when selected", async () => {
    await runDevcontainerScaffold({
      packageRoot,
      repoRoot,
      providers: ["antigravity"],
      editors: [],
      ollama: false,
      cron: false,
      tmux: false,
      force: false,
      dryRun: false,
    });
    const container = JSON.parse(String(findWriteCall("devcontainer.json")[1]));
    expect(container.mounts).toEqual(
      expect.arrayContaining([
        expect.stringContaining("target=/home/node/.config/antigravity,type=volume"),
        expect.stringContaining("target=/home/node/.gemini,type=volume"),
      ]),
    );
    expect(findWriteCall("post-create.sh")[1]).toContain(
      "https://antigravity.google/cli/install.sh",
    );
  });

  it("leaves out everything about Copilot when it is not selected", async () => {
    await runDevcontainerScaffold({
      packageRoot,
      repoRoot,
      preset: "full",
      providers: ["claude", "codex", "opencode", "antigravity"],
      editors: [],
      ollama: false,
      cron: false,
      tmux: false,
      force: false,
      dryRun: false,
    });

    expect(findWriteCall("devcontainer.json")[1]).not.toMatch(/copilot/iu);
    expect(findWriteCall("post-create.sh")[1]).not.toMatch(/copilot/iu);
  });

  it("should add Emacs tools, setup, and init template only when requested", async () => {
    await runDevcontainerScaffold({
      packageRoot,
      repoRoot,
      providers: [],
      editors: ["emacs"],
      ollama: false,
      cron: false,
      tmux: false,
      force: false,
      dryRun: false,
    });

    expect(writeFileMock).toHaveBeenCalledTimes(9);
    const jsonCall = findWriteCall("devcontainer.json");
    const json = JSON.parse(String(jsonCall[1]));
    const aptPackages =
      json.features["ghcr.io/rocker-org/devcontainer-features/apt-packages:1"].packages;
    expect(aptPackages).toContain("emacs-nox");
    expect(aptPackages).toContain("ripgrep");

    const shCall = findWriteCall("post-create.sh");
    expect(shCall[1]).toContain("typescript-language-server@6.0.1");
    expect(shCall[1]).toContain("yaml-language-server@1.24.0");
    expect(shCall[1]).toContain("bash-language-server@5.8.1");
    expect(shCall[1]).toContain('MARKSMAN_VERSION="2026-02-08"');
    expect(shCall[1]).toContain('[ ! -f "$HOME/.emacs" ]');
    expect(shCall[1]).toContain('[ ! -f "$HOME/.emacs.el" ]');
    expect(shCall[1]).toContain('[ ! -f "$HOME/.emacs.d/init.el" ]');
    expect(shCall[1]).toContain('[ ! -f "$HOME/.config/emacs/init.el" ]');

    const initCall = findWriteCall("init.el");
    expect(initCall[1]).toBe(";;; bundled Emacs defaults");
  });

  it("should combine the recommended preset with explicit options", async () => {
    await runDevcontainerScaffold({
      packageRoot,
      repoRoot,
      preset: "recommended",
      providers: ["codex"],
      editors: ["emacs"],
      ollama: false,
      cron: true,
      tmux: false,
      force: false,
      dryRun: false,
    });

    const json = JSON.parse(String(findWriteCall("devcontainer.json")[1]));
    const aptPackages =
      json.features["ghcr.io/rocker-org/devcontainer-features/apt-packages:1"].packages;
    expect(aptPackages.split(",").filter((item: string) => item === "emacs-nox")).toHaveLength(1);
    expect(aptPackages).toContain("vim-nox");
    expect(aptPackages).toContain("tmux");
    expect(aptPackages).toContain("cron");
    expect(aptPackages).toContain("gh");
    expect(json.mounts).toContain(
      "source=repo-specdojo-gh,target=/home/node/.config/gh,type=volume",
    );
    expect(json.customizations.vscode.extensions).toEqual(
      expect.arrayContaining([
        "mhutchie.git-graph",
        "davidanson.vscode-markdownlint",
        "redhat.vscode-yaml",
        "esbenp.prettier-vscode",
        "unifiedjs.vscode-remark",
        "yzhang.markdown-all-in-one",
        "streetsidesoftware.code-spell-checker",
        "editorconfig.editorconfig",
        "usernamehw.errorlens",
        "tamasfe.even-better-toml",
        "openai.chatgpt",
      ]),
    );
    expect(json.customizations.vscode.extensions).not.toContain("anthropic.claude-code");
    expect(json.customizations.vscode.settings["[markdown]"]).toMatchObject({
      "editor.defaultFormatter": "esbenp.prettier-vscode",
      "editor.formatOnSave": true,
    });
    expect(json.customizations.vscode.settings["[yaml]"]).toMatchObject({
      "editor.defaultFormatter": "esbenp.prettier-vscode",
      "editor.formatOnSave": true,
    });
    expect(json.customizations.vscode.settings["yaml.schemas"]).toHaveProperty(
      "https://docs.specdojo.org/schemas/v1/exec-defaults.schema.yaml",
      ".specdojo/exec-defaults.yaml",
    );

    expect(findWriteCall("vimrc")[1]).toBe("set number\n");
    const script = String(findWriteCall("post-create.sh")[1]);
    expect(script).toContain('[ ! -f "$HOME/.vimrc" ]');
    expect(script).toContain('[ ! -f "$HOME/.vim/vimrc" ]');
    expect(script).toContain('cp "${SCRIPT_DIR}/vim/vimrc" "$HOME/.vimrc"');

    const extensions = JSON.parse(String(findWriteCall("extensions.json")[1]));
    expect(extensions.recommendations).toEqual(json.customizations.vscode.extensions);
  });

  it("should preserve existing VS Code extension recommendations and add only missing ones", async () => {
    // Windows では製品が `\\` 区切りのパスを渡すため、`/` に揃えてから照合する。
    existsSyncMock.mockImplementation((p) => {
      const file = String(p).replaceAll("\\", "/");
      if (file.endsWith(".vscode/extensions.json")) return true;
      if (file.includes("/repo/.devcontainer")) return false;
      return file.includes("templates");
    });
    const originalReadFile = readFileMock.getMockImplementation();
    readFileMock.mockImplementation(async (p) => {
      if (String(p).replaceAll("\\", "/").endsWith(".vscode/extensions.json")) {
        return JSON.stringify({ recommendations: ["existing.extension", "mhutchie.git-graph"] });
      }
      return originalReadFile?.(p) ?? "";
    });

    await runDevcontainerScaffold({
      packageRoot,
      repoRoot,
      preset: "recommended",
      providers: [],
      editors: [],
      ollama: false,
      cron: false,
      tmux: false,
      force: false,
      dryRun: false,
    });

    const extensions = JSON.parse(String(findWriteCall("extensions.json")[1]));
    expect(extensions.recommendations[0]).toBe("existing.extension");
    expect(
      extensions.recommendations.filter((extension: string) => extension === "mhutchie.git-graph"),
    ).toHaveLength(1);
  });

  it("should reject an unknown preset", async () => {
    await expect(
      runDevcontainerScaffold({
        packageRoot,
        repoRoot,
        preset: "unknown",
        providers: [],
        editors: [],
        ollama: false,
        cron: false,
        tmux: false,
        force: false,
        dryRun: false,
      }),
    ).rejects.toThrow("Unknown Dev Container preset: unknown");
    expect(writeFileMock).not.toHaveBeenCalled();
  });

  it("should install the Emacs init where Emacs will load it without overwriting user config", async () => {
    await runDevcontainerScaffold({
      packageRoot,
      repoRoot,
      providers: [],
      editors: ["emacs"],
      ollama: false,
      cron: false,
      tmux: false,
      force: false,
      dryRun: false,
    });

    const script = String(findWriteCall("post-create.sh")[1]);
    const actualFs = await vi.importActual<typeof fs>("node:fs");
    const temporaryRoot = actualFs.mkdtempSync(path.join(os.tmpdir(), "specdojo-emacs-home-"));
    const fakeBin = path.join(temporaryRoot, "bin");
    actualFs.mkdirSync(fakeBin);
    actualFs.writeFileSync(path.join(fakeBin, "sudo"), "#!/usr/bin/env bash\nexit 0\n", {
      mode: 0o755,
    });
    actualFs.writeFileSync(path.join(fakeBin, "curl"), "#!/usr/bin/env bash\nexit 0\n", {
      mode: 0o755,
    });
    actualFs.writeFileSync(path.join(fakeBin, "dpkg"), "#!/usr/bin/env bash\necho amd64\n", {
      mode: 0o755,
    });
    actualFs.writeFileSync(path.join(fakeBin, "sha256sum"), "#!/usr/bin/env bash\nexit 0\n", {
      mode: 0o755,
    });
    actualFs.writeFileSync(path.join(fakeBin, "npm"), "#!/usr/bin/env bash\nexit 0\n", {
      mode: 0o755,
    });
    actualFs.writeFileSync(path.join(fakeBin, "rm"), "#!/usr/bin/env bash\nexit 0\n", {
      mode: 0o755,
    });

    const cases = [
      {
        name: "an empty home",
        prepare: (_home: string) => undefined,
        installedPath: ".config/emacs/init.el",
      },
      {
        name: "an existing .emacs.d directory",
        prepare: (home: string) => actualFs.mkdirSync(path.join(home, ".emacs.d")),
        installedPath: ".emacs.d/init.el",
      },
      {
        name: "an existing .emacs file",
        prepare: (home: string) => actualFs.writeFileSync(path.join(home, ".emacs"), "user config"),
        installedPath: undefined,
      },
    ];

    try {
      for (const testCase of cases) {
        const home = path.join(temporaryRoot, testCase.name.replaceAll(" ", "-"));
        const workspace = path.join(home, "workspace");
        actualFs.mkdirSync(path.join(workspace, ".devcontainer", "emacs"), { recursive: true });
        actualFs.writeFileSync(
          path.join(workspace, ".devcontainer", "emacs", "init.el"),
          ";;; bundled Emacs defaults",
        );
        testCase.prepare(home);
        const postCreatePath = path.join(workspace, ".devcontainer", "post-create.sh");
        actualFs.writeFileSync(postCreatePath, script);

        // 別のフォルダから起動しても、同梱の設定はスクリプトの置き場から写す。
        const result = spawnSync("bash", [postCreatePath], {
          cwd: home,
          encoding: "utf8",
          env: { ...process.env, HOME: home, PATH: `${fakeBin}:${process.env.PATH ?? ""}` },
        });

        expect(result.status, `${testCase.name}: ${result.stderr}`).toBe(0);
        const configInit = path.join(home, ".config", "emacs", "init.el");
        const legacyInit = path.join(home, ".emacs.d", "init.el");
        if (testCase.installedPath) {
          const installedPath = path.join(home, testCase.installedPath);
          expect(actualFs.readFileSync(installedPath, "utf8")).toBe(";;; bundled Emacs defaults");
          expect(result.stdout).toContain(
            `Installed Emacs init: ${path.posix.join(bashHomePath(home), testCase.installedPath)}`,
          );
        } else {
          expect(actualFs.existsSync(configInit)).toBe(false);
          expect(actualFs.existsSync(legacyInit)).toBe(false);
          expect(result.stdout).not.toContain("Installed Emacs init:");
        }
      }
    } finally {
      actualFs.rmSync(temporaryRoot, { recursive: true, force: true });
    }
  });

  it("should install the Vim config only when the user has no existing Vim config", async () => {
    await runDevcontainerScaffold({
      packageRoot,
      repoRoot,
      providers: [],
      editors: ["vim"],
      ollama: false,
      cron: false,
      tmux: false,
      force: false,
      dryRun: false,
    });

    const script = String(findWriteCall("post-create.sh")[1]);
    const actualFs = await vi.importActual<typeof fs>("node:fs");
    const temporaryRoot = actualFs.mkdtempSync(path.join(os.tmpdir(), "specdojo-vim-home-"));
    const fakeBin = path.join(temporaryRoot, "bin");
    actualFs.mkdirSync(fakeBin);
    actualFs.writeFileSync(path.join(fakeBin, "npm"), "#!/usr/bin/env bash\nexit 0\n", {
      mode: 0o755,
    });

    const cases = [
      { name: "empty", existingPath: undefined, expectInstalled: true },
      { name: "vimrc", existingPath: ".vimrc", expectInstalled: false },
      { name: "vim-directory", existingPath: ".vim/vimrc", expectInstalled: false },
    ];

    try {
      for (const testCase of cases) {
        const home = path.join(temporaryRoot, testCase.name);
        const workspace = path.join(home, "workspace");
        actualFs.mkdirSync(path.join(workspace, ".devcontainer", "vim"), { recursive: true });
        actualFs.writeFileSync(path.join(workspace, ".devcontainer", "vim", "vimrc"), "bundled");
        if (testCase.existingPath) {
          const existingPath = path.join(home, testCase.existingPath);
          actualFs.mkdirSync(path.dirname(existingPath), { recursive: true });
          actualFs.writeFileSync(existingPath, "user config");
        }

        const postCreatePath = path.join(workspace, ".devcontainer", "post-create.sh");
        actualFs.writeFileSync(postCreatePath, script);

        const result = spawnSync("bash", [postCreatePath], {
          cwd: home,
          encoding: "utf8",
          env: { ...process.env, HOME: home, PATH: `${fakeBin}:${process.env.PATH ?? ""}` },
        });

        expect(result.status, `${testCase.name}: ${result.stderr}`).toBe(0);
        const vimrc = path.join(home, ".vimrc");
        if (testCase.expectInstalled) {
          expect(actualFs.readFileSync(vimrc, "utf8")).toBe("bundled");
          expect(result.stdout).toContain(
            `Installed Vim config: ${path.posix.join(bashHomePath(home), ".vimrc")}`,
          );
        } else if (testCase.existingPath === ".vimrc") {
          expect(actualFs.readFileSync(vimrc, "utf8")).toBe("user config");
        } else {
          expect(actualFs.existsSync(vimrc)).toBe(false);
        }
      }
    } finally {
      actualFs.rmSync(temporaryRoot, { recursive: true, force: true });
    }
  });

  it("should load the bundled Emacs init without errors when Emacs is available", async () => {
    const actualFs = await vi.importActual<typeof fs>("node:fs");
    const temporaryHome = actualFs.mkdtempSync(path.join(os.tmpdir(), "specdojo-emacs-test-"));
    try {
      const result = spawnSync(
        "emacs",
        ["--batch", "-Q", "-l", path.join(process.cwd(), "templates/devcontainer/emacs/init.el")],
        {
          encoding: "utf8",
          env: { ...process.env, HOME: temporaryHome },
        },
      );
      if (result.error && "code" in result.error && result.error.code === "ENOENT") return;
      expect(result.status, result.stderr).toBe(0);
    } finally {
      actualFs.rmSync(temporaryHome, { recursive: true, force: true });
    }
  });

  it("should keep the default seccomp profile without the codex provider", async () => {
    await runDevcontainerScaffold({
      packageRoot,
      repoRoot,
      providers: ["claude", "opencode"],
      editors: [],
      ollama: false,
      cron: false,
      tmux: false,
      force: false,
      dryRun: false,
    });

    const jsonCall = findWriteCall("devcontainer.json");
    const json = JSON.parse(String(jsonCall[1]));
    expect(json).not.toHaveProperty("runArgs");
    const shCall = findWriteCall("post-create.sh");
    expect(shCall[1]).not.toContain("bubblewrap");
  });

  it("should normalize the repository name used as the volume prefix", async () => {
    await runDevcontainerScaffold({
      packageRoot,
      repoRoot: "/workspaces/My Project!",
      providers: [],
      editors: [],
      ollama: false,
      cron: false,
      tmux: false,
      force: false,
      dryRun: false,
    });

    const jsonCall = findWriteCall("devcontainer.json");
    const json = JSON.parse(String(jsonCall[1]));
    expect(json.mounts).toContain(
      "source=my-project-specdojo-git,target=/home/node/.config/git,type=volume",
    );
  });

  it("should override the workspace parent name", async () => {
    await runDevcontainerScaffold({
      packageRoot,
      repoRoot,
      workspaceName: "stable-workspace",
      providers: [],
      editors: [],
      ollama: false,
      cron: false,
      tmux: false,
      force: false,
      dryRun: false,
    });

    const json = JSON.parse(String(findWriteCall("devcontainer.json")[1]));
    expect(json.workspaceMount).toContain("target=/workspaces/stable-workspace,");
    expect(json.workspaceFolder).toBe(
      "/workspaces/stable-workspace/${localWorkspaceFolderBasename}",
    );
  });

  it.each(["has space", "nested/path", "control\nname", ".", ".."])(
    "should reject an invalid workspace name: %j",
    async (workspaceName) => {
      await expect(
        runDevcontainerScaffold({
          packageRoot,
          repoRoot,
          workspaceName,
          providers: [],
          editors: [],
          ollama: false,
          cron: false,
          tmux: false,
          force: false,
          dryRun: false,
        }),
      ).rejects.toThrow("Invalid workspace name");
      expect(writeFileMock).not.toHaveBeenCalled();
    },
  );

  it("should reject an invalid detected workspace parent name", async () => {
    await expect(
      runDevcontainerScaffold({
        packageRoot,
        repoRoot: "/workspaces/has space/app1-specdojo",
        providers: [],
        editors: [],
        ollama: false,
        cron: false,
        tmux: false,
        force: false,
        dryRun: false,
      }),
    ).rejects.toThrow("Invalid workspace name");
    expect(writeFileMock).not.toHaveBeenCalled();
  });

  describe("remoteEnv configuration", () => {
    it("should prepend ~/.local/bin to PATH and preserve other remoteEnv variables", async () => {
      readFileMock.mockImplementation(async (p) => {
        const file = String(p);
        if (file.endsWith("devcontainer.json")) {
          return Promise.resolve(
            JSON.stringify({
              remoteUser: "testuser",
              workspaceMount: "source=...,target=...",
              workspaceFolder: "...",
              features: {},
              mounts: [],
              containerEnv: {},
              remoteEnv: {
                CUSTOM_VAR: "custom_value",
                ANOTHER_VAR: "another_value",
              },
            }),
          );
        }
        if (file.endsWith("post-create.sh")) return Promise.resolve("npm install");
        if (file.endsWith("specdojo-tmux.sh.sample")) {
          return Promise.resolve("#!/usr/bin/env bash\necho sample");
        }
        return Promise.resolve("");
      });

      await runDevcontainerScaffold({
        packageRoot,
        repoRoot,
        providers: [],
        editors: [],
        ollama: false,
        cron: false,
        tmux: false,
        force: false,
        dryRun: false,
      });

      const json = JSON.parse(String(findWriteCall("devcontainer.json")[1]));
      expect(json.remoteEnv).toEqual({
        CUSTOM_VAR: "custom_value",
        ANOTHER_VAR: "another_value",
        PATH: "/home/testuser/.local/bin:${containerEnv:PATH}",
      });
    });

    it("should prepend ~/.local/bin when PATH is already in remoteEnv", async () => {
      readFileMock.mockImplementation(async (p) => {
        const file = String(p);
        if (file.endsWith("devcontainer.json")) {
          return Promise.resolve(
            JSON.stringify({
              remoteUser: "node",
              workspaceMount: "source=...,target=...",
              workspaceFolder: "...",
              features: {},
              mounts: [],
              containerEnv: {},
              remoteEnv: {
                PATH: "/opt/custom/bin:${containerEnv:PATH}",
              },
            }),
          );
        }
        if (file.endsWith("post-create.sh")) return Promise.resolve("npm install");
        if (file.endsWith("specdojo-tmux.sh.sample")) {
          return Promise.resolve("#!/usr/bin/env bash\necho sample");
        }
        return Promise.resolve("");
      });

      await runDevcontainerScaffold({
        packageRoot,
        repoRoot,
        providers: [],
        editors: [],
        ollama: false,
        cron: false,
        tmux: false,
        force: false,
        dryRun: false,
      });

      const json = JSON.parse(String(findWriteCall("devcontainer.json")[1]));
      expect(json.remoteEnv).toEqual({
        PATH: "/home/node/.local/bin:/opt/custom/bin:${containerEnv:PATH}",
      });
    });

    it("should not duplicate ~/.local/bin when it is already in PATH", async () => {
      readFileMock.mockImplementation(async (p) => {
        const file = String(p);
        if (file.endsWith("devcontainer.json")) {
          return Promise.resolve(
            JSON.stringify({
              remoteUser: "node",
              workspaceMount: "source=...,target=...",
              workspaceFolder: "...",
              features: {},
              mounts: [],
              containerEnv: {},
              remoteEnv: {
                PATH: "/home/node/.local/bin:${containerEnv:PATH}",
              },
            }),
          );
        }
        if (file.endsWith("post-create.sh")) return Promise.resolve("npm install");
        if (file.endsWith("specdojo-tmux.sh.sample")) {
          return Promise.resolve("#!/usr/bin/env bash\necho sample");
        }
        return Promise.resolve("");
      });

      await runDevcontainerScaffold({
        packageRoot,
        repoRoot,
        providers: [],
        editors: [],
        ollama: false,
        cron: false,
        tmux: false,
        force: false,
        dryRun: false,
      });

      const json = JSON.parse(String(findWriteCall("devcontainer.json")[1]));
      expect(json.remoteEnv).toEqual({
        PATH: "/home/node/.local/bin:${containerEnv:PATH}",
      });
    });
  });

  describe("remote-host sample generation", () => {
    it("extracts published ports from appPort and forwardPorts", () => {
      expect(
        extractPublishedPorts({
          appPort: [5173, "5174:5174", "127.0.0.1:5175:5175"],
          forwardPorts: [4321, 5173],
        }),
      ).toEqual([5173, 5174, 5175, 4321]);

      // 番号がコンテナを作るまで決まらない値は数えない。
      expect(extractPublishedPorts({ appPort: [OPEN_DOCS_APP_PORT, 4321] })).toEqual([4321]);
      expect(extractPublishedPorts({ appPort: 3000 })).toEqual([3000]);
      expect(extractPublishedPorts({})).toEqual([]);
    });

    it("generates ssh-config.sample with LocalForward when ports are present", () => {
      const config = generateSshConfigSample([5173, 5174]);
      expect(config).toContain("Host <host>");
      expect(config).toContain("Host <host>-tmux");
      expect(config).toContain("RequestTTY force");
      expect(config).toContain("RemoteCommand ~/bin/specdojo-tmux.sh");
      expect(config).toContain("LocalForward 5173 127.0.0.1:5173");
      expect(config).toContain("LocalForward 5174 127.0.0.1:5174");
    });

    it("generates ssh-config.sample with example comment when no ports are present", () => {
      const config = generateSshConfigSample([]);
      expect(config).toContain("Host <host>");
      expect(config).toContain("Host <host>-tmux");
      expect(config).toContain("RequestTTY force");
      expect(config).toContain("RemoteCommand ~/bin/specdojo-tmux.sh");
      expect(config).toContain(
        "RemoteCommand は非対話シェルで動くため、接続先端末の ~/.zshrc などの PATH 設定は読み込まれません。",
      );
      expect(config).toContain("ssh <host> 'command -v devcontainer'");
      expect(config).toContain("# 例: LocalForward 5173 127.0.0.1:5173");
      expect(config).not.toMatch(/^\s*LocalForward/m);
    });

    it("writes remote-host samples including published ports from devcontainer.json", async () => {
      readFileMock.mockImplementation(async (p) => {
        const file = String(p);
        if (file.endsWith("devcontainer.json")) {
          return Promise.resolve(
            JSON.stringify({
              appPort: [5173, 5174],
              forwardPorts: [4321],
              workspaceMount:
                "source=${localWorkspaceFolder}/..,target=/workspaces/__SPECDOJO_WORKSPACE_NAME__,type=bind,consistency=cached",
              workspaceFolder:
                "/workspaces/__SPECDOJO_WORKSPACE_NAME__/${localWorkspaceFolderBasename}",
              mounts: [],
            }),
          );
        }
        if (file.endsWith("post-create.sh")) return Promise.resolve("npm install");
        if (file.endsWith("specdojo-tmux.sh.sample")) {
          return Promise.resolve("#!/usr/bin/env bash\necho sample tmux");
        }
        return Promise.resolve("");
      });

      await runDevcontainerScaffold({
        packageRoot,
        repoRoot,
        providers: [],
        editors: [],
        ollama: false,
        cron: false,
        tmux: false,
        force: false,
        dryRun: false,
      });

      const tmuxCall = findWriteCall("specdojo-tmux.sh.sample");
      expect(String(tmuxCall[0])).toBe(
        path.join(repoRoot, ".devcontainer", "remote-host", "specdojo-tmux.sh.sample"),
      );
      expect(String(tmuxCall[1])).toContain("echo sample tmux");

      const sshCall = findWriteCall("ssh-config.sample");
      expect(String(sshCall[0])).toBe(
        path.join(repoRoot, ".devcontainer", "remote-host", "ssh-config.sample"),
      );
      const sshContent = String(sshCall[1]);
      expect(sshContent).toContain("LocalForward 5173 127.0.0.1:5173");
      expect(sshContent).toContain("LocalForward 5174 127.0.0.1:5174");
      expect(sshContent).toContain("LocalForward 4321 127.0.0.1:4321");

      expect(stdoutWrite).toHaveBeenCalledWith(
        expect.stringContaining("Written: .devcontainer/remote-host/specdojo-tmux.sh.sample"),
      );
      expect(stdoutWrite).toHaveBeenCalledWith(
        expect.stringContaining("Written: .devcontainer/remote-host/ssh-config.sample"),
      );
      expect(stdoutWrite).toHaveBeenCalledWith(
        expect.stringContaining(
          "Remote host: copy .devcontainer/remote-host/specdojo-tmux.sh.sample",
        ),
      );
    });

    it("writes remote-host samples with comment example when no ports are configured", async () => {
      await runDevcontainerScaffold({
        packageRoot,
        repoRoot,
        providers: [],
        editors: [],
        ollama: false,
        cron: false,
        tmux: false,
        force: false,
        dryRun: false,
      });

      const sshCall = findWriteCall("ssh-config.sample");
      const sshContent = String(sshCall[1]);
      expect(sshContent).toContain("# 例: LocalForward 5173 127.0.0.1:5173");
      expect(sshContent).not.toMatch(/^\s*LocalForward \d+/m);
    });

    it("does not overwrite existing samples when force is false", async () => {
      existsSyncMock.mockImplementation((p) => {
        const file = String(p);
        if (file.includes(".devcontainer")) return true;
        if (file.includes("templates")) return true;
        return false;
      });

      await runDevcontainerScaffold({
        packageRoot,
        repoRoot,
        providers: [],
        editors: [],
        ollama: false,
        cron: false,
        tmux: false,
        force: false,
        dryRun: false,
      });

      expect(stdoutWrite).toHaveBeenCalledWith(expect.stringContaining("Skipped (already exists)"));
      expect(writeFileMock).not.toHaveBeenCalled();
    });

    it("overwrites existing samples when force is true", async () => {
      existsSyncMock.mockImplementation((p) => {
        const file = String(p);
        if (file.includes(".devcontainer")) return true;
        if (file.includes("templates")) return true;
        return false;
      });

      await runDevcontainerScaffold({
        packageRoot,
        repoRoot,
        providers: [],
        editors: [],
        ollama: false,
        cron: false,
        tmux: false,
        force: true,
        dryRun: false,
      });

      expect(findWriteCall("specdojo-tmux.sh.sample")).toBeDefined();
      expect(findWriteCall("ssh-config.sample")).toBeDefined();
    });

    it("generates specdojo-tmux.sh.sample calling .specdojo/host/devcontainer-tmux.sh", async () => {
      const actualFs = await vi.importActual<typeof fs>("node:fs");
      const tmuxTemplate = actualFs.readFileSync(
        path.join(process.cwd(), "templates/devcontainer/remote-host/specdojo-tmux.sh.sample"),
        "utf8",
      );
      readFileMock.mockImplementation(async (p) => {
        const file = String(p);
        if (file.endsWith("devcontainer.json")) {
          return Promise.resolve(
            JSON.stringify({
              remoteUser: "developer",
              workspaceMount:
                "source=${localWorkspaceFolder}/..,target=/workspaces/__SPECDOJO_WORKSPACE_NAME__,type=bind,consistency=cached",
              workspaceFolder:
                "/workspaces/__SPECDOJO_WORKSPACE_NAME__/${localWorkspaceFolderBasename}",
              mounts: [],
            }),
          );
        }
        if (file.endsWith("post-create.sh")) return Promise.resolve("npm install");
        if (file.endsWith("specdojo-tmux.sh.sample")) {
          return Promise.resolve(tmuxTemplate);
        }
        return Promise.resolve("");
      });

      await runDevcontainerScaffold({
        packageRoot,
        repoRoot,
        providers: [],
        editors: [],
        ollama: false,
        cron: false,
        tmux: false,
        force: false,
        dryRun: false,
      });

      const tmuxCall = findWriteCall("specdojo-tmux.sh.sample");
      const tmuxContent = String(tmuxCall[1]);
      expect(tmuxContent).toContain(
        'exec bash "$workspace_dir/.specdojo/host/devcontainer-tmux.sh" "$workspace_dir"',
      );
      expect(tmuxContent).toContain('workspace_dir="${1:-$HOME/<path-to-workspace>/<repo-name>}"');
      expect(tmuxContent).toContain(".specdojo/host/devcontainer-tmux.sh");
    });
  });

  describe("shutdownAction configuration", () => {
    it("should generate devcontainer.json with shutdownAction set to none using the template", async () => {
      const actualFs = await vi.importActual<typeof fs>("node:fs");
      const devcontainerTemplate = actualFs.readFileSync(
        path.join(process.cwd(), "templates/devcontainer/devcontainer.json"),
        "utf8",
      );
      const postCreateTemplate = actualFs.readFileSync(
        path.join(process.cwd(), "templates/devcontainer/post-create.sh"),
        "utf8",
      );
      readFileMock.mockImplementation(async (p) => {
        const file = String(p);
        if (file.endsWith("devcontainer.json")) return Promise.resolve(devcontainerTemplate);
        if (file.endsWith("post-create.sh")) return Promise.resolve(postCreateTemplate);
        if (file.endsWith("specdojo-tmux.sh.sample")) {
          return Promise.resolve("#!/usr/bin/env bash\necho sample");
        }
        return Promise.resolve("");
      });

      await runDevcontainerScaffold({
        packageRoot,
        repoRoot,
        providers: [],
        editors: [],
        ollama: false,
        cron: false,
        tmux: false,
        force: false,
        dryRun: false,
      });

      const jsonCall = findWriteCall("devcontainer.json");
      const json = JSON.parse(String(jsonCall[1]));
      expect(json.shutdownAction).toBe("none");
    });
  });
});
