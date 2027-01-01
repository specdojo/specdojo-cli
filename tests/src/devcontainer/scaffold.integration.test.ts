import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { runDevcontainerScaffold } from "../../../src/devcontainer/scaffold.js";
import { runDevcontainerHostScript } from "../../../src/devcontainer/host-script.js";
import { gitEnvironment } from "../../../src/shared/git-environment.js";

const PACKAGE_ROOT = resolve(process.cwd());
const REMOTE_COMMAND_PATH = "/usr/bin:/bin";
const tempDirs: string[] = [];

interface ScaffoldFixture {
  home: string;
  repo: string;
  root: string;
  postCreateScript: string;
  tmuxScript: string;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

async function createScaffoldFixture(
  providers: string[] = [],
  preset?: string,
): Promise<ScaffoldFixture> {
  const root = mkdtempSync(join(tmpdir(), "specdojo-devcontainer-scripts-"));
  tempDirs.push(root);
  const home = join(root, "home");
  const repo = join(root, "workspace", "repo");
  mkdirSync(home, { recursive: true });
  mkdirSync(repo, { recursive: true });
  for (const dir of [
    ".config/git",
    ".claude",
    ".codex",
    ".copilot",
    ".config/opencode",
    ".local/share/opencode",
    ".config/gh",
    ".config/antigravity",
    ".gemini",
  ]) {
    mkdirSync(join(home, dir), { recursive: true });
  }
  writeFileSync(join(home, ".config/git/config"), "");

  await runDevcontainerScaffold({
    packageRoot: PACKAGE_ROOT,
    repoRoot: repo,
    preset,
    providers,
    editors: [],
    ollama: false,
    cron: false,
    tmux: true,
    force: false,
    dryRun: false,
    // ホスト側のポートは、実行する機械の使用状況によらず既定の番号にする。
    hostPortEnvironment: {
      insideContainer: () => true,
      reservedPorts: async () => new Set<number>(),
      isListening: async () => false,
    },
  });

  await runDevcontainerHostScript({
    packageRoot: PACKAGE_ROOT,
    repoRoot: repo,
    dryRun: false,
  });

  return {
    home,
    repo,
    root,
    postCreateScript: join(repo, ".devcontainer", "post-create.sh"),
    tmuxScript: join(repo, ".devcontainer", "remote-host", "specdojo-tmux.sh.sample"),
  };
}

function writeExecutable(path: string, content: string): void {
  writeFileSync(path, content, "utf8");
  chmodSync(path, 0o755);
}

/** post-create が D2 CLI をネットワークから取りに行かないよう、正しい版の d2 を置く。 */
function writeInstalledD2(fakeBin: string): void {
  writeExecutable(join(fakeBin, "d2"), "#!/bin/bash\necho 0.9.0\n");
}

function configureTmuxScript(
  sourcePath: string,
  targetPath: string,
  options: { repo: string },
): void {
  const configured = readFileSync(sourcePath, "utf8").replace(
    "${1:-$HOME/<path-to-workspace>/<repo-name>}",
    `\${1:-${options.repo}}`,
  );
  writeExecutable(targetPath, configured);
}

function runScript(
  script: string,
  cwd: string,
  env: Record<string, string>,
): SpawnSyncReturns<string> {
  return spawnSync("/bin/bash", [script], {
    cwd,
    encoding: "utf8",
    env: { ...env, GIT_CONFIG_GLOBAL: join(env.HOME, ".config/git/config") },
  });
}

function fakeCommandBody(command: string, behavior = "exit 0"): string {
  return `#!/bin/bash
{
  printf '${command}'
  for arg in "$@"; do
    printf '\\t%s' "$arg"
  done
  printf '\\n'
} >>"$COMMAND_LOG"
${behavior}
`;
}

describe("scaffolded devcontainer shell scripts", () => {
  it("runs the tmux helper with a RemoteCommand-like PATH and the configured node bin", async () => {
    const fixture = await createScaffoldFixture();
    const fakeBin = join(fixture.root, "node-bin");
    const commandLog = join(fixture.root, "commands.log");
    const containerState = join(fixture.root, "container-started");
    const configuredScript = join(fixture.root, "specdojo-tmux.sh");
    mkdirSync(fakeBin);

    writeExecutable(
      join(fakeBin, "docker"),
      fakeCommandBody(
        "docker",
        `case "$1" in
  info)
    exit 0
    ;;
  ps)
    if [ -f "$FAKE_CONTAINER_STATE" ]; then
      printf 'container-123\\n'
    fi
    exit 0
    ;;
  inspect)
    printf 'bind\\t${fixture.root}/workspace\\t/workspaces/workspace\\n'
    exit 0
    ;;
  exec)
    exit 0
    ;;
esac
exit 1`,
      ),
    );
    writeExecutable(
      join(fakeBin, "devcontainer"),
      fakeCommandBody(
        "devcontainer",
        `: >"$FAKE_CONTAINER_STATE"
exit 0`,
      ),
    );
    configureTmuxScript(fixture.tmuxScript, configuredScript, {
      repo: fixture.repo,
    });

    const result = runScript(configuredScript, fixture.repo, {
      COMMAND_LOG: commandLog,
      FAKE_CONTAINER_STATE: containerState,
      HOME: fixture.home,
      PATH: `${fakeBin}:${REMOTE_COMMAND_PATH}`,
      SPECDOJO_NODE_BIN: fakeBin,
    });

    expect(result.status, result.stderr).toBe(0);
    const calls = readFileSync(commandLog, "utf8").trim().split("\n");
    expect(calls).toContain(`devcontainer\tup\t--workspace-folder\t${fixture.repo}`);
    expect(calls).toContain(
      "docker\texec\t-it\t--detach-keys=ctrl-]\t-u\tnode\t-w\t/workspaces/workspace/repo\tcontainer-123\ttmux\tnew-session\t-A\t-s\tspecdojo",
    );
  });

  it("calls devcontainer up instead of execing into an unrelated vsc container when matching container is stopped", async () => {
    const fixture = await createScaffoldFixture();
    const fakeBin = join(fixture.root, "node-bin");
    const commandLog = join(fixture.root, "commands.log");
    const containerState = join(fixture.root, "container-started");
    const configuredScript = join(fixture.root, "specdojo-tmux.sh");
    mkdirSync(fakeBin);

    writeExecutable(
      join(fakeBin, "docker"),
      fakeCommandBody(
        "docker",
        `case "$1" in
  info)
    exit 0
    ;;
  ps)
    for arg in "$@"; do
      if [ "$arg" = "--format" ]; then
        printf 'other-container\\tvsc-other-image\\n'
        exit 0
      fi
    done
    if [ -f "$FAKE_CONTAINER_STATE" ]; then
      printf 'target-container-456\\n'
    fi
    exit 0
    ;;
  inspect)
    printf 'bind\\t${fixture.root}/workspace\\t/workspaces/workspace\\n'
    exit 0
    ;;
  exec)
    exit 0
    ;;
esac
exit 1`,
      ),
    );
    writeExecutable(
      join(fakeBin, "devcontainer"),
      fakeCommandBody(
        "devcontainer",
        `: >"$FAKE_CONTAINER_STATE"
exit 0`,
      ),
    );
    configureTmuxScript(fixture.tmuxScript, configuredScript, {
      repo: fixture.repo,
    });

    const result = runScript(configuredScript, fixture.repo, {
      COMMAND_LOG: commandLog,
      FAKE_CONTAINER_STATE: containerState,
      HOME: fixture.home,
      PATH: `${fakeBin}:${REMOTE_COMMAND_PATH}`,
      SPECDOJO_NODE_BIN: fakeBin,
    });

    expect(result.status, result.stderr).toBe(0);
    const calls = readFileSync(commandLog, "utf8").trim().split("\n");
    expect(calls).toContain(`devcontainer\tup\t--workspace-folder\t${fixture.repo}`);
    expect(calls).toContain(
      "docker\texec\t-it\t--detach-keys=ctrl-]\t-u\tnode\t-w\t/workspaces/workspace/repo\ttarget-container-456\ttmux\tnew-session\t-A\t-s\tspecdojo",
    );
    expect(calls.some((call) => call.includes("other-container"))).toBe(false);
  });

  it("fails with diagnostics when container_workspace_dir does not exist in the container", async () => {
    const fixture = await createScaffoldFixture();
    const fakeBin = join(fixture.root, "node-bin");
    const commandLog = join(fixture.root, "commands.log");
    const configuredScript = join(fixture.root, "specdojo-tmux.sh");
    mkdirSync(fakeBin);

    writeExecutable(
      join(fakeBin, "docker"),
      fakeCommandBody(
        "docker",
        `case "$1" in
  info)
    exit 0
    ;;
  ps)
    printf 'container-123\\n'
    exit 0
    ;;
  inspect)
    printf 'bind\\t${fixture.root}/workspace\\t/workspaces/workspace\\n'
    exit 0
    ;;
  exec)
    for arg in "$@"; do
      if [ "$arg" = "test" ]; then
        exit 1
      fi
    done
    exit 0
    ;;
esac
exit 1`,
      ),
    );
    writeExecutable(join(fakeBin, "devcontainer"), fakeCommandBody("devcontainer"));
    configureTmuxScript(fixture.tmuxScript, configuredScript, {
      repo: fixture.repo,
    });

    const result = runScript(configuredScript, fixture.repo, {
      COMMAND_LOG: commandLog,
      HOME: fixture.home,
      PATH: `${fakeBin}:${REMOTE_COMMAND_PATH}`,
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("container-123");
    expect(result.stderr).toContain("/workspaces/workspace/repo");
    const calls = readFileSync(commandLog, "utf8").trim().split("\n");
    expect(calls.some((call) => call.includes("tmux\tnew-session"))).toBe(false);
  });

  it("fails with diagnostics when container cannot be started or found", async () => {
    const fixture = await createScaffoldFixture();
    const fakeBin = join(fixture.root, "node-bin");
    const commandLog = join(fixture.root, "commands.log");
    const configuredScript = join(fixture.root, "specdojo-tmux.sh");
    mkdirSync(fakeBin);

    writeExecutable(join(fakeBin, "docker"), fakeCommandBody("docker", "exit 0"));
    writeExecutable(join(fakeBin, "devcontainer"), fakeCommandBody("devcontainer", "exit 0"));
    configureTmuxScript(fixture.tmuxScript, configuredScript, {
      repo: fixture.repo,
    });

    const result = runScript(configuredScript, fixture.repo, {
      COMMAND_LOG: commandLog,
      HOME: fixture.home,
      PATH: `${fakeBin}:${REMOTE_COMMAND_PATH}`,
      SPECDOJO_NODE_BIN: fakeBin,
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("Failed to start or find devcontainer");
  });

  it("fails when devcontainer-tmux.sh is missing in the workspace", async () => {
    const fixture = await createScaffoldFixture();
    const configuredScript = join(fixture.root, "specdojo-tmux.sh");
    configureTmuxScript(fixture.tmuxScript, configuredScript, {
      repo: fixture.repo,
    });
    rmSync(join(fixture.repo, ".specdojo", "host", "devcontainer-tmux.sh"));

    const result = runScript(configuredScript, fixture.repo, {
      HOME: fixture.home,
      PATH: REMOTE_COMMAND_PATH,
    });

    expect(result.status).not.toBe(0);
  });

  it("restores ~/.local ownership and creates ~/.local/bin before an agent installer", async () => {
    const fixture = await createScaffoldFixture(["claude"]);
    const fakeBin = join(fixture.root, "fake-bin");
    const commandLog = join(fixture.root, "commands.log");
    mkdirSync(fakeBin);
    for (const dir of [
      join(fixture.home, ".local"),
      join(fixture.home, ".local", "share"),
      join(fixture.home, ".local", "share", "opencode"),
      join(fixture.home, ".config"),
    ]) {
      mkdirSync(dir, { recursive: true });
    }

    writeFileSync(join(fixture.repo, "package.json"), "{}\n", "utf8");
    writeExecutable(join(fakeBin, "sudo"), fakeCommandBody("sudo"));
    writeExecutable(join(fakeBin, "npm"), fakeCommandBody("npm"));
    writeExecutable(
      join(fakeBin, "curl"),
      fakeCommandBody(
        "curl",
        `if [ -d "$HOME/.local/bin" ]; then
  printf 'curl-state\\tlocal-bin-present\\n' >>"$COMMAND_LOG"
else
  printf 'curl-state\\tlocal-bin-missing\\n' >>"$COMMAND_LOG"
fi
printf ':\\n'`,
      ),
    );
    writeExecutable(
      join(fakeBin, "git"),
      fakeCommandBody(
        "git",
        `if [ "$1" = "rev-parse" ]; then
  printf '%s\\n' "$FAKE_REPO"
  exit 0
fi
if [ "$1" = "config" ] && [ "$2" = "--global" ] && [ "$3" = "--get-all" ]; then
  exit 1
fi
exit 0`,
      ),
    );

    const result = runScript(fixture.postCreateScript, fixture.repo, {
      COMMAND_LOG: commandLog,
      FAKE_REPO: fixture.repo,
      HOME: fixture.home,
      PATH: `${fakeBin}:${REMOTE_COMMAND_PATH}`,
    });

    expect(result.status, result.stderr).toBe(0);
    expect(existsSync(join(fixture.home, ".local", "bin"))).toBe(true);
    const calls = readFileSync(commandLog, "utf8").trim().split("\n");
    const nonRecursiveChowns = calls.filter((call) => call.startsWith("sudo\tchown\t"));
    expect(nonRecursiveChowns.some((call) => call.endsWith(`\t${fixture.home}/.local`))).toBe(true);
    expect(nonRecursiveChowns.some((call) => call.endsWith(`\t${fixture.home}/.local/share`))).toBe(
      true,
    );
    expect(calls).toContain("curl-state\tlocal-bin-present");
    expect(calls).toContain("npm\tinstall\t--no-audit\t--no-fund");
  });

  it("hands the worktree and node_modules volumes to the user and runs npm ci on an empty volume", async () => {
    const fixture = await createScaffoldFixture();
    const fakeBin = join(fixture.root, "fake-bin");
    const commandLog = join(fixture.root, "commands.log");
    mkdirSync(fakeBin);
    writeFileSync(join(fixture.repo, "package.json"), "{}\n", "utf8");
    writeFileSync(join(fixture.repo, "package-lock.json"), "{}\n", "utf8");
    writeExecutable(join(fakeBin, "sudo"), fakeCommandBody("sudo"));
    writeExecutable(join(fakeBin, "npm"), fakeCommandBody("npm"));
    writeInstalledD2(fakeBin);
    writeExecutable(
      join(fakeBin, "git"),
      fakeCommandBody(
        "git",
        `if [ "$1" = "rev-parse" ]; then
  printf '%s\\n' "$FAKE_REPO"
  exit 0
fi
if [ "$1" = "config" ] && [ "$2" = "--global" ] && [ "$3" = "--get-all" ]; then
  exit 1
fi
exit 0`,
      ),
    );

    const result = runScript(fixture.postCreateScript, fixture.repo, {
      COMMAND_LOG: commandLog,
      FAKE_REPO: fixture.repo,
      HOME: fixture.home,
      PATH: `${fakeBin}:${REMOTE_COMMAND_PATH}`,
    });

    expect(result.status, result.stderr).toBe(0);
    const calls = readFileSync(commandLog, "utf8").trim().split("\n");
    // The container path of ../<repository>-worktrees, used without a project config.
    const worktrees = "/workspaces/workspace/repo-worktrees";
    const nodeModules = join(fixture.repo, "node_modules");
    for (const dir of [worktrees, nodeModules]) {
      expect(calls).toContain(`sudo\tmkdir\t-p\t${dir}`);
      expect(
        calls.some((call) => call.startsWith("sudo\tchown\t") && call.endsWith(`\t${dir}`)),
      ).toBe(true);
    }
    expect(calls).toContain(
      `git\t-C\t${fixture.repo}\tconfig\t--local\tgc.worktreePruneExpire\tnever`,
    );
    expect(calls).toContain("npm\tci\t--no-audit\t--no-fund");
    expect(calls).not.toContain("npm\tinstall\t--no-audit\t--no-fund");
  });

  it.each([
    [undefined, "repo-worktrees"],
    ["../shared/nested/worktrees", "shared/nested/worktrees"],
  ])(
    "makes the host directory of worktree_base %s before the container is created",
    async (worktreeBase, expected) => {
      const root = mkdtempSync(join(tmpdir(), "specdojo-devcontainer-initialize-"));
      tempDirs.push(root);
      const repo = join(root, "workspace", "repo");
      mkdirSync(repo, { recursive: true });
      await runDevcontainerScaffold({
        packageRoot: PACKAGE_ROOT,
        repoRoot: repo,
        worktreeBase,
        providers: [],
        editors: [],
        ollama: false,
        cron: false,
        tmux: false,
        force: false,
        dryRun: false,
      });
      const { initializeCommand } = JSON.parse(
        readFileSync(join(repo, ".devcontainer", "devcontainer.json"), "utf8"),
      ) as { initializeCommand: string };
      const initialize = () =>
        spawnSync("/bin/sh", ["-c", initializeCommand], { cwd: repo, encoding: "utf8" });

      expect(initialize().status).toBe(0);
      const directory = join(root, "workspace", expected);
      expect(statSync(directory).uid).toBe(process.getuid?.());

      // It runs again at every start, and keeps the content without a message.
      writeFileSync(join(directory, "kept"), "");
      const again = initialize();
      expect([again.status, again.stdout, again.stderr]).toEqual([0, "", ""]);
      expect(existsSync(join(directory, "kept"))).toBe(true);
    },
  );

  it.each([false, true])(
    "finds the lifecycle scripts from another directory (cron: %s)",
    async (cron) => {
      const root = mkdtempSync(join(tmpdir(), "specdojo devcontainer commands "));
      tempDirs.push(root);
      const parent = join(root, "parent folder");
      const repo = join(parent, "my repo");
      const elsewhere = join(root, "elsewhere");
      mkdirSync(repo, { recursive: true });
      mkdirSync(elsewhere);
      await runDevcontainerScaffold({
        packageRoot: PACKAGE_ROOT,
        repoRoot: repo,
        workspaceName: "ws",
        providers: [],
        editors: [],
        ollama: false,
        cron,
        tmux: false,
        force: false,
        dryRun: false,
      });
      const json = JSON.parse(
        readFileSync(join(repo, ".devcontainer", "devcontainer.json"), "utf8"),
      ) as {
        containerEnv: Record<string, string>;
        postCreateCommand: string;
        postStartCommand: string;
        postAttachCommand: string;
      };
      // Dev Containers replaces the variable, and the parent of the repository is mounted.
      const scriptDir = json.containerEnv.SPECDOJO_DEVCONTAINER_DIR.replace(
        "${localWorkspaceFolderBasename}",
        "my repo",
      ).replace("/workspaces/ws", parent);
      const names = ["post-create.sh", "post-start.sh", "kill-stale-vscode.sh"];
      for (const name of [...names, ...(cron ? ["ensure-cron.sh"] : [])]) {
        writeFileSync(join(repo, ".devcontainer", name), `echo ${name}\n`, "utf8");
      }

      const run = (command: string) =>
        spawnSync("/bin/sh", ["-c", command], {
          cwd: elsewhere,
          encoding: "utf8",
          env: { PATH: REMOTE_COMMAND_PATH, SPECDOJO_DEVCONTAINER_DIR: scriptDir },
        });

      for (const [command, expected] of [
        [json.postCreateCommand, "post-create.sh\n"],
        [json.postStartCommand, "post-start.sh\n"],
        [json.postAttachCommand, `${cron ? "ensure-cron.sh\n" : ""}kill-stale-vscode.sh\n`],
      ]) {
        const result = run(command);
        expect([result.status, result.stdout], result.stderr).toEqual([0, expected]);
      }
    },
  );

  it.each(["another repository", "an empty directory"])(
    "prepares the repository of the script when post-create runs from %s",
    async (from) => {
      const fixture = await createScaffoldFixture();
      const fakeBin = join(fixture.root, "fake-bin");
      const commandLog = join(fixture.root, "commands.log");
      const other = join(fixture.root, "other");
      mkdirSync(fakeBin);
      mkdirSync(other);
      writeFileSync(join(fixture.repo, "package.json"), "{}\n", "utf8");
      writeExecutable(join(fakeBin, "sudo"), fakeCommandBody("sudo"));
      writeInstalledD2(fakeBin);
      // npm は実行されたフォルダを記録する。
      writeExecutable(
        join(fakeBin, "npm"),
        '#!/bin/bash\nprintf \'npm\\t%s\\n\' "$PWD" >>"$COMMAND_LOG"\n',
      );
      const env = {
        COMMAND_LOG: commandLog,
        HOME: fixture.home,
        PATH: `${fakeBin}:${REMOTE_COMMAND_PATH}`,
      };
      const init = (cwd: string) =>
        expect(
          spawnSync("git", ["init", "-q"], { cwd, env: { ...gitEnvironment(), ...env } }).status,
        ).toBe(0);
      init(fixture.repo);
      if (from === "another repository") init(other);

      const result = runScript(fixture.postCreateScript, other, env);

      expect(result.status, result.stderr).toBe(0);
      const calls = readFileSync(commandLog, "utf8");
      expect(calls).toContain(`sudo\tmkdir\t-p\t${join(fixture.repo, "node_modules")}\n`);
      expect(calls).not.toContain(join(other, "node_modules"));
      expect(calls).toContain(`npm\t${fixture.repo}`);
      const gitConfig = readFileSync(join(fixture.home, ".config/git/config"), "utf8");
      expect(gitConfig).toContain(`directory = ${fixture.repo}\n`);
      expect(gitConfig).not.toContain(`directory = ${other}\n`);
      expect(readFileSync(join(fixture.repo, ".git/config"), "utf8")).toContain(
        "worktreePruneExpire = never",
      );
      if (from === "another repository") {
        expect(readFileSync(join(other, ".git/config"), "utf8")).not.toContain(
          "worktreePruneExpire",
        );
      }
    },
  );

  it("passes bash syntax checks for generated lifecycle scripts and helpers", async () => {
    const fixture = await createScaffoldFixture(["claude", "codex", "opencode", "copilot"], "full");

    for (const script of [
      fixture.postCreateScript,
      fixture.tmuxScript,
      ...[
        "post-start.sh",
        "prepare-agent-dirs.sh",
        "ensure-cron.sh",
        "install-d2.sh",
        "kill-stale-vscode.sh",
      ].map((name) => join(fixture.repo, ".devcontainer", name)),
    ]) {
      const result = spawnSync("/bin/bash", ["-n", script], { encoding: "utf8" });
      expect(result.status, `${script}: ${result.stderr}`).toBe(0);
    }
  });

  const shellcheckAvailable =
    spawnSync("shellcheck", ["--version"], {
      encoding: "utf8",
    }).status === 0;

  it.skipIf(!shellcheckAvailable)(
    "passes shellcheck for generated lifecycle scripts and helpers when installed",
    async () => {
      const fixture = await createScaffoldFixture(
        ["claude", "codex", "opencode", "copilot"],
        "full",
      );

      for (const script of [
        fixture.postCreateScript,
        fixture.tmuxScript,
        ...[
          "post-start.sh",
          "prepare-agent-dirs.sh",
          "ensure-cron.sh",
          "install-d2.sh",
          "kill-stale-vscode.sh",
        ].map((name) => join(fixture.repo, ".devcontainer", name)),
      ]) {
        const result = spawnSync("shellcheck", [script], { encoding: "utf8" });
        expect(result.status, `${script}: ${result.stdout}${result.stderr}`).toBe(0);
      }
    },
  );
});

describe("D2 CLI installer of the Dev Container", () => {
  const VERSION = /D2_VERSION = "([^"]+)"/u.exec(
    readFileSync(join(PACKAGE_ROOT, "packages/docs-site/src/d2.mjs"), "utf8"),
  )?.[1];

  /** curl が渡す書庫は、version だけに答える d2 を入れた本物の tar.gz にする。 */
  async function installerFixture(options: { machine?: string; curl?: string } = {}) {
    const fixture = await createScaffoldFixture();
    const fakeBin = join(fixture.root, "fake-bin");
    const commandLog = join(fixture.root, "commands.log");
    const packed = join(fixture.root, "packed");
    const packedBin = join(packed, `d2-v${VERSION}`, "bin");
    const archive = join(fixture.root, "d2.tar.gz");
    mkdirSync(fakeBin);
    mkdirSync(packedBin, { recursive: true });
    writeFileSync(commandLog, "");
    writeFileSync(join(fixture.repo, "package.json"), "{}\n", "utf8");
    writeExecutable(join(packedBin, "d2"), `#!/bin/bash\necho v${VERSION}\n`);
    expect(spawnSync("tar", ["-czf", archive, "-C", packed, "."]).status).toBe(0);
    writeExecutable(join(fakeBin, "sudo"), fakeCommandBody("sudo"));
    writeExecutable(join(fakeBin, "npm"), fakeCommandBody("npm"));
    writeExecutable(
      join(fakeBin, "uname"),
      `#!/bin/bash\nif [ "$1" = -s ]; then echo Linux; else echo ${options.machine ?? "x86_64"}; fi\n`,
    );
    writeExecutable(
      join(fakeBin, "curl"),
      fakeCommandBody(
        "curl",
        options.curl ??
          `while [ "$#" -gt 0 ]; do if [ "$1" = -o ]; then cp '${archive}' "$2"; fi; shift; done`,
      ),
    );
    return {
      fakeBin,
      installed: join(fixture.home, ".local/bin/d2"),
      calls: () => readFileSync(commandLog, "utf8"),
      postCreate: () =>
        runScript(fixture.postCreateScript, fixture.repo, {
          COMMAND_LOG: commandLog,
          HOME: fixture.home,
          PATH: `${fakeBin}:${REMOTE_COMMAND_PATH}`,
        }),
    };
  }

  it.each([
    ["x86_64", "amd64"],
    ["aarch64", "arm64"],
    ["arm64", "arm64"],
  ])("installs the pinned version on %s and keeps it on the next run", async (machine, arch) => {
    const fixture = await installerFixture({ machine });
    // 版の違う d2 が別の場所にあっても入れる。
    writeExecutable(join(fixture.fakeBin, "d2"), "#!/bin/bash\necho 0.8.0\n");
    writeExecutable(
      join(fixture.fakeBin, "sha256sum"),
      '#!/bin/bash\nprintf "sha256sum\\t%s\\n" "$(cat)" >>"$COMMAND_LOG"\n',
    );

    const first = fixture.postCreate();

    expect(first.status, first.stderr).toBe(0);
    expect(first.stderr).not.toContain("Warning: D2 CLI");
    expect(spawnSync(fixture.installed, ["version"], { encoding: "utf8" }).stdout).toBe(
      `v${VERSION}\n`,
    );
    const calls = fixture.calls();
    expect(calls).toContain(
      `https://github.com/d2lang/d2/releases/download/v${VERSION}/d2-v${VERSION}-linux-${arch}.tar.gz`,
    );
    const digest = new RegExp(`^D2_SHA256_${arch.toUpperCase()}="([0-9a-f]{64})"$`, "mu").exec(
      readFileSync(join(PACKAGE_ROOT, "templates/devcontainer/install-d2.sh"), "utf8"),
    )?.[1];
    expect(digest).toBeDefined();
    expect(calls).toContain(`sha256sum\t${digest}  `);

    const second = fixture.postCreate();
    expect(second.status, second.stderr).toBe(0);
    expect(second.stdout).toContain(`D2 CLI v${VERSION} is already installed.`);
    expect(fixture.calls().match(/^curl\t/gmu)).toHaveLength(1);
  });

  it.each([
    ["the download fails", { curl: "exit 22" }],
    ["the checksum differs", {}],
    ["the platform has no release", { machine: "riscv64" }],
  ])("warns and finishes the creation of the container when %s", async (_name, options) => {
    const fixture = await installerFixture(options);

    const result = fixture.postCreate();

    expect(result.status, result.stderr).toBe(0);
    expect(existsSync(fixture.installed)).toBe(false);
    expect(result.stderr).toContain(`Warning: D2 CLI v${VERSION} was not installed.`);
    expect(result.stderr).toContain("Retry with: bash .devcontainer/install-d2.sh");
    expect(result.stderr).toContain(
      `https://github.com/d2lang/d2/releases/tag/v${VERSION} and put it in`,
    );
    expect(fixture.calls()).toContain("npm\tinstall\t--no-audit\t--no-fund");
  });
});

describe("devcontainer lifecycle", () => {
  it.each(["minimal", "recommended", "full"])(
    "generates lifecycle files and selected configuration directories for %s",
    async (preset) => {
      const fixture = await createScaffoldFixture(
        ["claude", "codex", "opencode", "antigravity", "copilot"],
        preset,
      );
      const json = JSON.parse(
        readFileSync(join(fixture.repo, ".devcontainer/devcontainer.json"), "utf8"),
      );
      expect(json.postStartCommand).toBe('bash "$SPECDOJO_DEVCONTAINER_DIR/post-start.sh"');
      expect(json.postAttachCommand).toContain("kill-stale-vscode.sh");
      expect(json.postAttachCommand).not.toContain("--include-terminals");
      expect(readFileSync(join(fixture.repo, ".devcontainer/kill-stale-vscode.sh"), "utf8")).toBe(
        readFileSync(join(PACKAGE_ROOT, "templates/devcontainer/kill-stale-vscode.sh"), "utf8"),
      );
      expect(json.postAttachCommand.includes("ensure-cron.sh")).toBe(preset === "full");
      expect(existsSync(join(fixture.repo, ".devcontainer/ensure-cron.sh"))).toBe(
        preset === "full",
      );
      expect(json.appPort).toEqual([5173]);
      expect(json.portsAttributes["5173"].label).toBe("SpecDojo docs");
      expect(json.runArgs).toEqual(
        expect.arrayContaining([
          "--add-host=host.docker.internal:host-gateway",
          "--security-opt=seccomp=unconfined",
        ]),
      );
      expect(
        readFileSync(join(fixture.repo, ".devcontainer/remote-host/ssh-config.sample"), "utf8"),
      ).toContain("LocalForward 5173 127.0.0.1:5173");
      const prepare = readFileSync(
        join(fixture.repo, ".devcontainer/prepare-agent-dirs.sh"),
        "utf8",
      );
      for (const mount of json.mounts as string[]) {
        const target = /target=(\/home\/node\/[^,]+)/.exec(mount)?.[1];
        if (target) expect(prepare).toContain(`"${target.replace("/home/node", "${HOME}")}"`);
      }
      expect(prepare).not.toContain("__SPECDOJO_AGENT_DIRS__");
      const manifest = readFileSync(join(fixture.repo, ".specdojo/distributed-files.json"), "utf8");
      for (const name of [
        "post-start.sh",
        "prepare-agent-dirs.sh",
        "kill-stale-vscode.sh",
        "install-d2.sh",
      ])
        expect(manifest).toContain(`.devcontainer/${name}`);
    },
  );

  it("prepares only selected configuration volumes and includes host Git settings once", async () => {
    const fixture = await createScaffoldFixture(["codex"]);
    const fakeBin = join(fixture.root, "fake-bin");
    mkdirSync(fakeBin);
    writeExecutable(join(fakeBin, "sudo"), '#!/bin/bash\nexec "$@"\n');
    const prepare = readFileSync(join(fixture.repo, ".devcontainer/prepare-agent-dirs.sh"), "utf8");
    expect(prepare).toContain('"${HOME}/.codex"');
    expect(prepare).not.toContain('"${HOME}/.claude"');
    expect(prepare).not.toContain('"${HOME}/.config/gh"');
    const script = join(fixture.repo, ".devcontainer/post-start.sh");
    for (let i = 0; i < 2; i++) {
      const result = runScript(script, fixture.repo, {
        HOME: fixture.home,
        PATH: `${fakeBin}:${REMOTE_COMMAND_PATH}`,
      });
      expect(result.status, result.stderr).toBe(0);
    }
    const config = readFileSync(join(fixture.home, ".config/git/config"), "utf8");
    expect(config.match(/\[include\]/g)).toHaveLength(1);
    expect(config).toContain(`${fixture.home}/.gitconfig`);
  });

  it.each(
    ["minimal", "recommended", "full"].flatMap((preset) => [
      { preset, providers: ["copilot"] },
      { preset, providers: ["claude", "copilot", "codex"] },
    ]),
  )("installs the Copilot CLI and keeps its sign-in: $preset $providers", async (options) => {
    const { repo } = await createScaffoldFixture(options.providers, options.preset);
    const read = (name: string) => readFileSync(join(repo, ".devcontainer", name), "utf8");
    const json = JSON.parse(read("devcontainer.json"));
    expect(json.mounts).toContain(
      "source=repo-specdojo-copilot,target=/home/node/.copilot,type=volume",
    );
    expect(json.containerEnv.COPILOT_HOME).toBe("/home/node/.copilot");
    expect(read("prepare-agent-dirs.sh")).toContain('"${HOME}/.copilot"');
    expect(read("post-create.sh")).toContain("sudo npm install -g @github/copilot@latest");
  });

  it.each([true, false])(
    "finishes post-create when the Copilot CLI install succeeds: %s",
    async (succeeds) => {
      const fixture = await createScaffoldFixture(["copilot"]);
      const fakeBin = join(fixture.root, "fake-bin");
      const commandLog = join(fixture.root, "commands.log");
      mkdirSync(fakeBin);
      writeFileSync(join(fixture.repo, "package.json"), "{}\n", "utf8");
      writeExecutable(
        join(fakeBin, "sudo"),
        fakeCommandBody("sudo", `if [ "$1" = npm ]; then exit ${succeeds ? 0 : 1}; fi`),
      );
      writeExecutable(join(fakeBin, "npm"), fakeCommandBody("npm"));
      writeInstalledD2(fakeBin);

      const result = runScript(fixture.postCreateScript, fixture.repo, {
        COMMAND_LOG: commandLog,
        HOME: fixture.home,
        PATH: `${fakeBin}:${REMOTE_COMMAND_PATH}`,
      });

      expect(result.status, result.stderr).toBe(0);
      const calls = readFileSync(commandLog, "utf8");
      expect(calls).toContain("sudo\tnpm\tinstall\t-g\t@github/copilot@latest\n");
      expect(calls).toMatch(/sudo\tchown\t-R\t\S+\t\S+\/\.copilot\n/u);
      // 失敗しても、後の依存の導入まで進む。
      expect(calls).toContain("npm\tinstall\t--no-audit\t--no-fund");
      expect(
        result.stdout.includes("Install it later with: sudo npm install -g @github/copilot"),
      ).toBe(!succeeds);
    },
  );

  it("starts cron only when installed and stopped", async () => {
    const fixture = await createScaffoldFixture([], "full");
    const fakeBin = join(fixture.root, "fake-bin");
    mkdirSync(fakeBin);
    const script = join(fixture.repo, ".devcontainer/ensure-cron.sh");
    const absent = spawnSync("/bin/bash", [script], { encoding: "utf8", env: { PATH: fakeBin } });
    expect(absent.status, absent.stderr).toBe(0);
    expect(absent.stdout).toContain("not installed");
    writeExecutable(join(fakeBin, "cron"), "#!/bin/bash\nexit 0\n");
    writeExecutable(
      join(fakeBin, "sudo"),
      '#!/bin/bash\nif [ "$3" = status ]; then exit "$CRON_STATUS"; fi\necho started\n',
    );
    for (const status of ["0", "1"]) {
      const result = spawnSync("/bin/bash", [script], {
        encoding: "utf8",
        env: { PATH: fakeBin, CRON_STATUS: status },
      });
      expect(result.status, result.stderr).toBe(0);
      expect(result.stdout.includes("started")).toBe(status === "1");
    }
  });

  it("keeps connected old servers and the newest server, and lists only idle leftovers in dry-run", async () => {
    const fixture = await createScaffoldFixture();
    const fakeBin = join(fixture.root, "fake-bin");
    mkdirSync(fakeBin);
    const oldServer = `/vscode/vscode-server/bin/linux-x64/${"a".repeat(40)}/out/server-main.js`;
    const newServer = `/vscode/vscode-server/bin/linux-x64/${"b".repeat(40)}/out/server-main.js`;
    writeExecutable(
      join(fakeBin, "ps"),
      `#!/bin/bash\nprintf '%s\\n' '100 1 900 1024 node ${oldServer}' '101 100 800 1024 extension' '200 1 100 1024 node ${newServer}' '300 1 900 1024 unrelated' '400 1 900 1024 vscode-server orphan'`,
    );
    writeExecutable(
      join(fakeBin, "ss"),
      '#!/bin/bash\nif [ "${CONNECTED:-}" = yes ]; then echo "users:((node,pid=101,fd=5))"; fi\n',
    );
    const script = join(fixture.repo, ".devcontainer/kill-stale-vscode.sh");
    for (const connected of ["yes", "no"]) {
      const result = spawnSync("/bin/bash", [script, "--dry-run"], {
        encoding: "utf8",
        env: { PATH: `${fakeBin}:${REMOTE_COMMAND_PATH}`, CONNECTED: connected },
      });
      expect(result.status, result.stderr).toBe(0);
      expect(result.stdout.includes("stale-server")).toBe(connected === "no");
      expect(result.stdout).toContain("orphan");
      expect(result.stdout).not.toContain(newServer);
      expect(result.stdout).not.toContain("unrelated");
    }
    const list = spawnSync("/bin/bash", [script, "--list"], {
      encoding: "utf8",
      env: { PATH: `${fakeBin}:${REMOTE_COMMAND_PATH}` },
    });
    expect(list.status, list.stderr).toBe(0);
    expect(list.stdout).toContain("PID");
    expect(list.stdout).not.toContain("unrelated");
  });
});
