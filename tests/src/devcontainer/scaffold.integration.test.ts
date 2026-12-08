import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { runDevcontainerScaffold } from "../../../src/devcontainer/scaffold.js";
import { runDevcontainerHostScript } from "../../../src/devcontainer/host-script.js";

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
    env,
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
    // The container path of the default worktree_base ../worktrees under /workspaces/<parent>.
    const worktrees = "/workspaces/workspace/worktrees";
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

  it("passes bash syntax checks for both generated scripts", async () => {
    const fixture = await createScaffoldFixture(["claude", "codex", "opencode"], "full");

    for (const script of [fixture.postCreateScript, fixture.tmuxScript]) {
      const result = spawnSync("/bin/bash", ["-n", script], { encoding: "utf8" });
      expect(result.status, `${script}: ${result.stderr}`).toBe(0);
    }
  });

  const shellcheckAvailable =
    spawnSync("shellcheck", ["--version"], {
      encoding: "utf8",
    }).status === 0;

  it.skipIf(!shellcheckAvailable)(
    "passes shellcheck for both generated scripts when shellcheck is installed",
    async () => {
      const fixture = await createScaffoldFixture(["claude", "codex", "opencode"], "full");

      for (const script of [fixture.postCreateScript, fixture.tmuxScript]) {
        const result = spawnSync("shellcheck", [script], { encoding: "utf8" });
        expect(result.status, `${script}: ${result.stdout}${result.stderr}`).toBe(0);
      }
    },
  );
});
