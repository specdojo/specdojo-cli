---
specdojo:
  id: specdojo:remote-host-development-guide
  type: guide
  status: draft
  translated_from:
    locale: ja
    source_hash: e715f4d78c02c7e974834d3398bfe4c6f54d3a430fb80b06f11eed3575997484
    date: "2027-01-02"
---

# Always-On Host Operation Guide

This guide shows an example setup in which you work through a remote connection to an always-on host, so that development continues without stopping agent execution. This document does not recommend a specific combination of products; it is an **example setup**.

**Audience**

- Developers who want periodic `routine` runs and long `exec run` executions to continue regardless of the state of their work terminal
- Developers of SpecDojo itself (only “Checking a generated Dev Container on an actual host”)

**What you will learn from this document**

- Why an always-on host is needed, which part corresponds to which function, connecting to the container, handling disconnection and reconnection, and periodic execution with cron

**What to read next**

- See the [[specdojo:routine-operation-guide|routine Operation Guide]] for the settings of periodic execution, and the [[specdojo:exec-config-guide|exec Configuration Guide]] for the settings of agent execution.

## 1. Why an always-on host is needed

SpecDojo assumes autonomous execution. The following two depend on the state of the work terminal.

| Function                        | Dependency                                                                                                                           |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `routine` (`routine run --due`) | Periodic execution by cron or the like. It does not start unless the host is running                                                 |
| `exec run`                      | Takes from several minutes to several tens of minutes each time. It is interrupted if the terminal is disconnected before completion |

When you work on a laptop, execution stops when you close the lid, let it sleep, or move around. **Running on a host that keeps running**, separate from the work terminal, removes this dependency.

`exec run --worktree` keeps the worktree, so it can be resumed even after an interruption (see “Handling a disconnected execution” for the commands). By default a person performs the resume operation, so an overnight `routine` stays stopped until the next morning. Only for the kinds selected in `watch.remedies` of exec-defaults does the watch (routine `rtn-exec-watch-scan`) issue the resume automatically. See “Applying remedies to stopped runs” in the [[specdojo:exec-watch-guide|Execution Watch Guide]] for details.

## 2. Elements of the setup

Combine the following four. None of them is a function of SpecDojo; they are general tools.

| Element                                     | Role                                           | Alternatives                                                   |
| ------------------------------------------- | ---------------------------------------------- | -------------------------------------------------------------- |
| Always-on host                              | The place of execution                         | A desktop at hand, a home server, a VM in the cloud            |
| Means of reaching the host over the network | Connects to the host when you are away from it | Tailscale, WireGuard, VPN, opening a port + key authentication |
| Terminal multiplexer                        | Keeps the shell even after a disconnection     | tmux, GNU Screen, Zellij                                       |
| Execution environment                       | Pins the dependencies and tools                | devcontainer, a local Node.js environment                      |

This document uses the combination of Tailscale + SSH + tmux + devcontainer as an example, but you may replace any of them as long as the role is fulfilled.

### 2.1. Generating a Dev Container (optional)

See “Dev Container” in the [[specdojo:environment-setup-guide|Environment Setup Guide]] for how to install Docker and the Dev Container CLI. Check the prerequisites before the introduction by running `npx specdojo doctor --devcontainer` on the host. A missing Dev Container CLI is reported as a warning, but the CLI is necessary in the setup of this guide, which starts the container from a terminal. tmux is used inside the container, so it does not need to be installed on the host. See `doctor` in the [[specdojo:command-reference-setup|CLI Command Reference (Setup and Settings)]] for details.

#### 2.1.1. Choosing the preset and provider

When the adopting repository has no `.devcontainer/`, check the targets with a dry run and then generate it. In `--provider`, specify the providers you actually use, separated by commas.

```bash
npx specdojo devcontainer scaffold --provider claude --preset recommended --dry-run
npx specdojo devcontainer scaffold --provider claude --preset recommended
```

In the setup of this guide, choose by the following criteria. See `devcontainer` in the [[specdojo:command-reference-setup|CLI Command Reference (Setup and Settings)]] for the content of the presets, all the options, replacing an existing `.devcontainer/`, and where credentials are stored.

| Purpose                                                  | What to specify                                               |
| -------------------------------------------------------- | ------------------------------------------------------------- |
| Keep the session with tmux inside the container          | `--preset recommended`, or add `--tmux` to `--preset minimal` |
| In addition, run periodically with cron in the container | `--preset full`, or add `--cron` to what is specified above   |

- **When including codex**: The restriction on syscalls (seccomp) is removed for the whole container, and isolation becomes weaker. On a host that can be reached from outside, include it only when necessary. The reason and the scope are also in the same `devcontainer` section.
- **Logging in to GitHub**: Run `gh auth login` inside the container only when necessary. The authentication remains in a named volume, and is also visible to agents that run as the same user. For this reason, the distributed agent permissions refuse `git push` and writes with `gh`. See “Permission settings per provider” in the [[specdojo:exec-config-guide|exec Configuration Guide]] for the differences by role and provider.

#### 2.1.2. Cautions on mounts and volumes

The generated `devcontainer.json` mounts not the adopting repository alone but its parent directory, at `/workspaces/<parent-name>`, which has the same name as on the host. For example, the working directory for `app1-workspace/app1-specdojo` is `/workspaces/app1-workspace/app1-specdojo`. This is because, in a separate-repository setup, the locations that `repos` refers to (e.g. `../app1`) and `worktree_base` (e.g. `../app1-specdojo-worktrees`) are outside the adopting repository. These Git repositories and worktrees are included in `safe.directory`. On the other hand, other files placed in the same parent directory are also visible from the container, so put files that you do not expose to the container, such as secrets, in another place.

The bind mount of the parent directory is slow at reading and writing files, so the location of exec worktrees (`worktree_base` in the settings; the dedicated worktrees of the synchronization branches of the register are also placed under its `.sync/` by default) and `node_modules` of the adopting repository are placed in named volumes prefixed with the repository name (`<repository-name>-specdojo-worktrees` and `<repository-name>-specdojo-node-modules`). `worktree_base` is read from `.specdojo/specdojo.config.json` at generation (for `init`, from the value it is going to write). When there is no project yet, `../<repository-name>-worktrees` is used, the same value that `init` or `config init` later writes for the first project. When there is a project without `worktree_base`, `../worktrees` is used, the same as the default of `exec run`. When it points outside the parent directory, for example with an absolute path, a warning is output and it is not placed in a volume.

- `post-create.sh` sets the owner of the volume locations (without descending into their content) to the user of the container, and runs `npm ci` when there is a `package-lock.json` and the volume for `node_modules` is empty. The volumes remain when the container is recreated, so run `npm ci` by hand when you update the dependencies.
- The worktrees in the volume are not visible from the host. So that `git gc` on the host does not delete the records of the worktrees, `post-create.sh` sets `gc.worktreePruneExpire` of the repository to `never`.
- The content of the volumes is not used when you run `specdojo` directly from the host. On the host, `worktree_base` and `node_modules` of the host are used.
- `initializeCommand` in `devcontainer.json` makes the `worktree_base` directory on the host with your permissions before the container is created. Without the directory, Docker makes it as root, and `exec run --worktree` run directly on the host cannot write to it. If it was already made as root, fix it with the `chown` command that `exec run --worktree` and `doctor` show.
- When you change `worktree_base` later, or when you use earlier generated files that have no volumes, either recreate them with `devcontainer scaffold --force`, or correct `mounts` and `initializeCommand` in `devcontainer.json` and `WORKTREE_DIR` in `post-create.sh` to match. Before recreating the container, integrate and remove the worktrees not yet integrated under `worktree_base` on the host. This is because, once a volume is mounted at that location, the content of the same directory on the host can no longer be seen from the container.

Git worktrees created inside the container record absolute paths. When you change the name of the parent directory on the host and recreate `.devcontainer/`, specify the previous name in `--workspace-name` and keep the path inside the container.

#### 2.1.3. Default settings of the editor, tmux, and the container

`recommended` / `full` add the following VS Code extensions and settings. Existing settings are not overwritten.

- Extensions: Git Graph, markdownlint, YAML, Prettier, remark, Markdown All in One, Code Spell Checker, EditorConfig, Error Lens, Even Better TOML, and the extensions of the selected providers. The same extensions are also added to the recommendations in `.vscode/extensions.json`.
- Settings: Markdown and YAML are formatted with Prettier on save, and the main SpecDojo YAML files are associated with the schemas in `docs/specdojo/schemas/v1/`.

`.devcontainer/emacs/init.el`, which is generated in setups that include Emacs (`--editor emacs`, or `recommended` and above), is copied only when none of `~/.emacs`, `~/.emacs.el`, `~/.emacs.d/init.el`, and `~/.config/emacs/init.el` exists. If there is `~/.emacs.d`, it is placed at `init.el` in it; otherwise it is placed at `~/.config/emacs/init.el`. The destination is output. You can change the default values in the generated template before the first creation, and after creation you edit the copy at the destination that was output.

In setups that include tmux (`--tmux`, or `recommended` and above), a `.devcontainer/tmux.conf` is generated that sets mouse operation (`set -g mouse on`), the clipboard (`set -g set-clipboard on`), and 256 colors (`set -g default-terminal "tmux-256color"` and `set -as terminal-overrides ',*:Tc'`). When the container is created, `post-create.sh` makes a symbolic link to this file at `~/.tmux.conf` (`ln -sfn`). If the user already has their own `~/.tmux.conf` (a regular file that is not a symbolic link), it is not overwritten, and the existing settings are protected.

At every start, `post-start.sh` takes care of creating the settings volumes of Git and the agents, of their owner and permissions, and of the include of the host's Git settings. On attaching, leftovers of VS Code Server are cleaned up while processes that are still connected are left running, and in setups that include cron, the service is started if it has not been started. By default, ptyHost and its descendants, and the agent CLIs (`claude`, `codex`, `agy`, `copilot`, and `opencode`, including when started with Node.js) and their descendants, are shown as protected. If a shell under ptyHost has a running child, the old server is also kept; if there is no child, or only a tmux client, it is stopped. Extension processes other than agents, such as language servers that have lost their parent, are to be stopped. Check the candidates to stop and what is protected with `bash .devcontainer/kill-stale-vscode.sh --dry-run`, and the whole list with `--list`. Add `--include-terminals` only when you stop terminals and CLIs as well (it can be used together with `--dry-run`). In an environment where the state of connections cannot be checked, nothing is stopped.

Port 5173 of the container is published with `appPort` for the documentation site. The port on the host is chosen by the main script when it creates the container (see “Connecting to the container through the host”). Before accepting connections from outside, replace Vite in the `package.json` of the adopting repository (the root one), run `npm install`, and check the result with `npm ls vite`.

```json
"overrides": {
  "vitepress": {
    "vite": "^6.4.6"
  }
}
```

The Vite 5 line that VitePress uses has no fixed version for [a vulnerability that lets an exposed development server run arbitrary code without authentication](https://github.com/advisories/GHSA-p4f5-76q4-ffq7). The `overrides` inside `@specdojo/docs-site` have no effect for users, so write the replacement in the adopting repository. With pnpm or Yarn, use their own way of replacing a dependency. If you specify that connections from outside are accepted while the version is still vulnerable, or cannot be determined, `specdojo-docs-site dev` stops without starting.

After the replacement, you can start `npx specdojo-docs-site dev . --host 0.0.0.0 --port 5173` in the container and view the site on the work terminal by adding the `LocalForward` line that the main script shows to the SSH settings. `runArgs` also includes the setting that resolves `host.docker.internal` to the gateway of the host. See `devcontainer scaffold` in the [[specdojo:command-reference-setup|CLI Command Reference (Setup and Settings)]] for details of the behavior.

The documentation site also needs the D2 CLI v0.9.0. The kata bundled with the package contain D2 diagrams, so it is needed even when the adopting repository has no D2 diagrams. In the generated `.devcontainer/`, `post-create.sh` calls `install-d2.sh`, which checks the version and the SHA-256 and installs it into `~/.local/bin` (Linux amd64 and arm64). If the download fails, the creation of the container continues, and a warning shows how to install it by hand.

- Without the D2 CLI, `dev` starts, shows a placeholder where each diagram would be, and warns once in the terminal. Install it and restart `dev` to see the diagrams. `build` fails, so that a site with missing diagrams is not published.
- When the version differs or the syntax of a diagram is invalid, both `dev` and `build` fail.

Add it to an existing `.devcontainer/` without `install-d2.sh` as follows.

1. Run `npx specdojo update --files-only`, and review and apply the addition of `install-d2.sh` and the difference in `post-create.sh`. If you have modified `post-create.sh` and do not apply the difference, add `bash "${SCRIPT_DIR}/install-d2.sh" || true` after the line `git config --global core.autocrlf input`.
2. Run `bash .devcontainer/install-d2.sh` inside the current container. It is installed automatically the next time the container is recreated.
3. Check that `npx specdojo doctor` shows no warning for `D2 CLI`.

The generated `devcontainer.json` adds `/home/node/.local/bin` (`/home/<remoteUser>/.local/bin` for a different user) to the beginning of `PATH` with `remoteEnv`, so CLIs in `~/.local/bin`, such as Claude Code, can be used as is in the terminals you open after the container is created and in the terminals of VS Code. In addition, `shutdownAction: "none"` is set, so the container does not stop even when you disconnect a client such as VS Code or close its window, and tmux sessions and background processing can be kept.

#### 2.1.4. Connecting to the container through the host

These steps make it possible to enter tmux in the container directly from the work terminal. They use the samples that the scaffold generates in `.devcontainer/remote-host/`, and the main script that `host-script` writes out. The supported OSs for the host are macOS, Linux, and WSL2 on Windows.

1. In the adopting repository, write out the main script (`.specdojo/host/devcontainer-tmux.sh`). If you generated it somewhere other than the host, commit it together with `.devcontainer/`, and bring it into the adopting repository on the always-on host.

   ```bash
   npx specdojo devcontainer host-script
   ```

2. In the adopting repository on the always-on host, copy the wrapper that calls the main script, and give it execute permission. Rewrite the default value of `workspace_dir` in the copied `~/bin/specdojo-tmux.sh` to the actual path of the adopting repository.

   ```bash
   mkdir -p ~/bin
   cp .devcontainer/remote-host/specdojo-tmux.sh.sample ~/bin/specdojo-tmux.sh
   chmod +x ~/bin/specdojo-tmux.sh
   ```

3. Add the content of `.devcontainer/remote-host/ssh-config.sample` to `~/.ssh/config` on the work terminal, and replace `<host>` and `<user>`. The sample contains two aliases: one for a normal connection to the host, and `<host>-tmux`, which enters tmux directly.
4. Connect from the work terminal. You are done when the tmux session `specdojo` in the container opens.

   ```bash
   ssh <host>-tmux
   ```

The main script enters a running container as is, and starts a stopped one with `docker start`. In either case, Node.js is not needed on the host. Only when there is no container does it run `devcontainer up` of the Dev Container CLI, through the user's login shell (`"$SHELL" -lic`). If the CLI is not found, set the environment variable `SPECDOJO_NODE_BIN` on the host to the directory that contains the CLI and Node.js. With mise, this is the directory of the shims (e.g. `~/.local/share/mise/shims`).

The main script handles the host port of the documentation site as follows.

- When it creates the container, it uses `SPECDOJO_DOCS_PORT` if it is set. Otherwise it uses the first port from 5173 to 5199 that nothing listens on and that no other container (stopped ones included) is assigned to. It does not choose a port when `devcontainer.json` has a fixed one. When neither `ss` nor `netstat` works and the ports cannot be checked, it says so and continues with 5173.
- Before entering tmux, it shows the URL to open, with the port that Docker really publishes. Over SSH, it also shows the `LocalForward` line to add to `~/.ssh/config` on the work terminal. You can read the message again after you leave tmux (`Ctrl-b d`).
- When a stopped container cannot start because its port is taken, it shows the reason and the commands for recreating the container, and ends. You remove and recreate the container yourself.

To keep the same port so that you do not have to rewrite `LocalForward`, remove the `#` from the `export SPECDOJO_DOCS_PORT=5183` line in the wrapper (`~/bin/specdojo-tmux.sh`) and set a free port before the container is created. For how to switch an existing project, see “Host port of the docs site” in the [[specdojo:environment-setup-guide|Environment Setup Guide]].

The working directory in the container is determined automatically from the mount information, and the user that runs the commands from `remoteUser` in `devcontainer.json`. See “Port forwarding does not reach through nested remote connections” for forwarding ports such as that of a development server.

### 2.2. Checking a generated Dev Container on an actual host

This section is for developers of the repository of SpecDojo itself (an adopting repository has no `tools/e2e/`). On a Mac host where the Docker daemon and the Dev Container CLI are available, you can run the following E2E. `tsx` cannot be used, because the host and the container share `node_modules`. The script uses only the standard library of Node, and needs Node 22.18 or later (a version that can strip the types and run it directly).

```bash
node tools/e2e/devcontainer-host-e2e.ts
```

This script packs the local source into an npm tarball, and runs `specdojo init --yes --provider claude --devcontainer` and `devcontainer up` in a new temporary repository. In the created container, it checks, item by item, the user, the owner of `~/.local/bin`, and the placement of tmux, Vim, Emacs, and the Claude Code CLI. To keep the premise that agents are not given the permissions of the host, it also checks that the development container has no Docker CLI.

Normally, whether or not the checks succeed, it finally deletes the temporary directory, the container, the named volumes for the test, and the container image newly created by the test. When you investigate a failed state, keep them by adding `--keep`, and after the investigation delete by hand the temporary directory and the Docker resources that were displayed.

```bash
node tools/e2e/devcontainer-host-e2e.ts --keep
```

When Docker or the Dev Container CLI is not available, the script displays the commands for checking and how to install the Dev Container CLI, and exits with exit code 1. You can install the Dev Container CLI with the following command.

```bash
npm install --global @devcontainers/cli
```

## 3. Example setup

```text
Work terminal (anywhere)
  └─ SSH (through a means of reaching the host, such as Tailscale)
       └─ Always-on host
            └─ devcontainer
                 ├─ tmux session
                 │    └─ specdojo exec run (manual execution)
                 └─ cron
                      └─ specdojo routine run --due (periodic execution)
```

The key point is to **start manual executions inside a tmux session in the container**. Even when SSH is cut, the tmux session remains, and you can reconnect and return to the same state. The steps in this guide and the distributed scripts assume that tmux runs only inside the container. Entering it from a tmux on the host as well makes tmux nested, so do not stack them.

## 4. Disconnection and reconnection

### 4.1. Entering the session

From the work terminal, enter with the alias prepared in “Connecting to the container through the host”. Use the same command to reconnect.

```bash
ssh <host>-tmux
```

When you are already inside the container, for example in the integrated terminal of an editor, enter the same session with the following command. `-A` means “attach if it exists, create it if not”.

```bash
tmux new-session -A -s specdojo
```

### 4.2. Starting executions inside the session

Enter the tmux session in the container, and then run the command.

```bash
npx specdojo exec run --project <project-id> --register <PJR-XXXX> --worktree
```

If you run it directly in the integrated terminal of an editor, it may end when the connection of the editor is cut. Start long executions inside tmux.

### 4.3. Handling a disconnected execution

Reconnecting does not automatically resume processing that was running.

| Target                                            | How to resume                                                                                          |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Register item (`exec run --register`)             | `exec run --project <project-id> --register <PJR-XXXX> --worktree --resume`                            |
| schedule task (such as with `--auto` or `--task`) | `exec resume --project <project-id> --task <task-id>`                                                  |
| Interactive session of an agent CLI               | The resume function of each CLI (each CLI keeps the conversation history)                              |
| `routine`                                         | Wait for the next start time, or run it explicitly with `routine run --project <project-id> --id <id>` |

For register items and schedule tasks, the worktree and the state of the pipeline remain if they were run in worktree mode. If the executor has completed, you can resume from the reporter stage. See “Interruption, correction, and re-execution” in the [[specdojo:exec-operation-guide|exec Operation Guide]] for the conditions under which you can resume.

### 4.4. When the session disappears

When you recreate the execution environment, the session also disappears.

| Operation                              | tmux session   |
| -------------------------------------- | -------------- |
| Disconnecting and reconnecting SSH     | Remains        |
| Reconnecting the editor                | Remains        |
| Restarting or recreating the container | **Disappears** |

Before recreating the container, confirm that nothing is running. See “Restoring after the container is restarted or recreated” for how to restore periodic execution.

## 5. Periodic execution

The CLI of `routine` does not stay resident, so call `routine run --due` from cron in the container. While the container is stopped, periodic execution also stops. Specify the handling of missed execution slots (`missed_run`) and overlapping starts (`overlap`) in the routine definition. See the [[specdojo:routine-operation-guide|routine Operation Guide]] for how to write the definition.

### 5.1. Registering cron

Register it while remaining the regular user (`node`), inside a container generated in a setup that includes cron (`--cron`, or `--preset full`).

1. Save the content to register as `.devcontainer/specdojo-routine.crontab`. The scaffold does not generate it, so create it by hand. Replace `<parent-name>` and `<repository-name>` with the actual names.

   ```cron
   PATH=/home/node/.local/bin:/usr/local/bin:/usr/bin:/bin
   GIT_CONFIG_GLOBAL=/home/node/.config/git/config
   CLAUDE_CONFIG_DIR=/home/node/.claude

   0 * * * * cd /workspaces/<parent-name>/<repository-name> && npx specdojo routine run --due >> logs/specdojo-routine.log 2>&1
   ```

   The environment variables of the terminal are not passed to cron jobs. Write here a `PATH` in which `npx` and the CLIs of the agents can be found, and the variables in `containerEnv` of `devcontainer.json`. `CLAUDE_CONFIG_DIR` is needed only when you use claude.

2. At the top of the adopting repository, create the location for the log, register the content, and start cron. Add `logs/` to `.gitignore`. Do not use `/var/log`: a regular user cannot write to it, and `routine run` does not start either if the log cannot be opened.

   ```bash
   mkdir -p logs
   crontab .devcontainer/specdojo-routine.crontab
   sudo service cron start
   ```

These steps use the crontab of the user, so there is no field for the user that runs the command. `crontab <file>` replaces the existing registration, so put any other registrations together in the same file. “cron settings in a devcontainer” in the routine Operation Guide is an example of the `/etc/cron.d` format (which has a field for the user that runs the command) used by the SpecDojo repository itself. Do not register in both.

### 5.2. Checking that it is working

```bash
# Whether cron is running
sudo service cron status

# What is registered
crontab -l

# Routines that are due at this moment (neither executes nor records)
npx specdojo routine run --due --dry-run

# Output after the next minute 0 of the hour has passed (the file does not exist before the first execution)
tail -n 100 logs/specdojo-routine.log
```

### 5.3. Restoring after the container is restarted or recreated

The generated setup starts cron when VS Code or the like attaches to the container (`postAttachCommand`). When the main script for connecting has started a stopped container with `docker start`, cron remains stopped even though you can enter tmux. Perform the following operation inside the container, and check with the steps in “Checking that it is working”.

| What happened               | Operation to perform inside the container                           |
| --------------------------- | ------------------------------------------------------------------- |
| The container was restarted | Run `sudo service cron start`                                       |
| The container was recreated | The registration is also gone, so redo step 2 of “Registering cron” |

## 6. Known limitations

### 6.1. Port forwarding does not reach through nested remote connections

In a nested setup of “work terminal → SSH → host → container”, the port forwarding that an editor sets up dynamically may not reach the work terminal. This is because the forwarding function of the editor is effective only for the connection on which the editor is started.

To deal with this, publish the port of the container with `appPort`, and forward it with SSH local forwarding. The following is an example for port 5173 on the host.

```text
# ~/.ssh/config
Host <host>-tmux
  LocalForward 5173 127.0.0.1:5173
```

`LocalForward` forwards one port per line, and is effective only for SSH connections that have that setting. When `appPort` or `forwardPorts` has fixed ports, the `LocalForward` lines for them are included in `<host>-tmux` of `ssh-config.sample`. When the port of the documentation site is not fixed, there is no line for it, so add the line that the main script shows and connect again. When you add ports later, add one line by hand for each published port. This method is effective while the SSH connection is up, and does not depend on whether an editor is running.

### 6.2. Starting the execution environment fails

In a non-interactive shell over SSH (such as with `RemoteCommand`), the `PATH` settings in files such as `~/.zshrc`, which are read by login shells and interactive terminals, are not read, and Docker or the startup commands may not be found. Before calling Docker for the first time, the main script looks for the executable in the following order.

1. If `SPECDOJO_DOCKER_BIN` is specified, use `docker` in that directory.
2. Look in the current `PATH`.
3. Ask the login shell (`"$SHELL" -lc`; `/bin/bash` if `SHELL` is not set) with `command -v docker`. Ignore messages output at startup, and take only the path of a file that can be executed.
4. Look in `/usr/local/bin`, `/opt/homebrew/bin`, `$HOME/.docker/bin`, `/Applications/Docker.app/Contents/Resources/bin`, `/snap/bin`, and `/usr/bin`, in this order.

The directory that was found is added to the beginning of `PATH`, and is carried over to the subsequent Docker calls and `devcontainer up`. What you specify in `SPECDOJO_DOCKER_BIN` is not the executable itself but the directory that contains `docker`. If the explicit specification is invalid, the script stops with an error without switching to another location. At the SSH destination, you can specify it, for example, as follows.

```bash
SPECDOJO_DOCKER_BIN=/opt/homebrew/bin bash .specdojo/host/devcontainer-tmux.sh /path/to/workspace
```

When Docker is not found, the script outputs the locations it searched and what to do for each OS to the standard error, and stops with exit code 1. Even when Docker is found, if `docker info` fails, the script stops in the same way before looking for the container.

| Host         | When Docker is not found                                                     | When `docker info` fails                                                                      |
| ------------ | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| macOS        | Install Docker Desktop                                                       | Start Docker Desktop, and check the Docker context                                            |
| Windows WSL2 | Start Docker Desktop, and enable WSL integration for the target distribution | Check that Docker Desktop is started and check the WSL integration                            |
| Linux        | Install Docker Engine                                                        | Start the docker service, check that the user belongs to the `docker` group, and log in again |

To reflect an update of the main script in an existing workspace, run `npx specdojo devcontainer host-script` again with the updated SpecDojo. The wrapper on the host can be used as is.

To check how the Dev Container CLI is searched for when the container has not been created, run the following from the machine you connect from.

```bash
ssh <host> 'command -v devcontainer'
```

If it is not found, see “Connecting to the container through the host” for setting `SPECDOJO_NODE_BIN`. To check the detailed `PATH`, run the following.

```bash
ssh <host> 'printf "PATH=%s\n" "$PATH"; command -v node || true; command -v devcontainer || true'
```

### 6.3. CLIs in ~/.local/bin are not found in terminals inside the container

The current `devcontainer scaffold` outputs `remoteEnv`, so this section is for environments generated with an old version such as v0.4.0. In a Dev Container environment generated with an old version, `devcontainer.json` has no `remoteEnv`, so `~/.local/bin` is not in `PATH` in the terminals you open after the container is created or in the terminals of VS Code, and CLIs such as Claude Code may not be found.

To fix an existing environment, add `remoteEnv` to `.devcontainer/devcontainer.json` (or add `PATH` to the existing `remoteEnv`), and rebuild the container.

```json
  "remoteEnv": {
    "PATH": "/home/node/.local/bin:${containerEnv:PATH}"
  }
```

If the user in the container is not `node`, change it to `/home/<remoteUser>/.local/bin` accordingly.

### 6.4. The container stops when the client disconnects

The current `devcontainer scaffold` outputs `shutdownAction: "none"`, so this section is also for old versions. In a Dev Container environment generated with an earlier version, `shutdownAction` is not specified in `devcontainer.json`, so when you disconnect a client such as VS Code, the container may stop automatically, and the tmux sessions and background processing running in the container may be interrupted.

To fix an existing environment, add `"shutdownAction": "none"` to `.devcontainer/devcontainer.json`.

```json
  "workspaceFolder": "/workspaces/<parent-name>/<repository-name>",
  "shutdownAction": "none",
  "init": true,
```

To apply the setting, restart the Dev Container (“Rebuild Container” in VS Code, or `devcontainer up`). Checking in actual operation that the container does not stop after disconnection must be done in a host environment where the Docker daemon is running (or an actual environment where the Dev Container CLI works).

### 6.5. Attaching fails with exit code 127

When you connect with “Attach to Running Container” in VS Code, the commands run from a folder other than the repository. A `devcontainer.json` generated with an old version specifies the scripts with relative paths, so commands such as `bash .devcontainer/kill-stale-vscode.sh` fail with `No such file or directory` (exit code 127). The connection itself succeeds.

Add `SPECDOJO_DEVCONTAINER_DIR` to `containerEnv` in `.devcontainer/devcontainer.json`, and change the three commands to use this environment variable. Use the same name for `<parent-name>` as in `workspaceFolder`.

```json
  "containerEnv": {
    "SPECDOJO_DEVCONTAINER_DIR": "/workspaces/<parent-name>/${localWorkspaceFolderBasename}/.devcontainer"
  },
  "postCreateCommand": "bash \"$SPECDOJO_DEVCONTAINER_DIR/post-create.sh\"",
  "postStartCommand": "bash \"$SPECDOJO_DEVCONTAINER_DIR/post-start.sh\"",
  "postAttachCommand": "bash \"$SPECDOJO_DEVCONTAINER_DIR/kill-stale-vscode.sh\"",
```

Keep the existing variables in `containerEnv`. If `postAttachCommand` also calls `ensure-cron.sh`, write it as follows.

```json
  "postAttachCommand": "bash \"$SPECDOJO_DEVCONTAINER_DIR/ensure-cron.sh\" && bash \"$SPECDOJO_DEVCONTAINER_DIR/kill-stale-vscode.sh\"",
```

Also bring `.devcontainer/post-create.sh` up to date. Change the line that sets `WORKSPACE_DIR` to `WORKSPACE_DIR="$(dirname "$SCRIPT_DIR")"`, and if there are `cp .devcontainer/...` lines, change their source to `"${SCRIPT_DIR}/..."`.

The environment variable is fixed when the container is created, so rebuild the container after the change. Without a rebuild, the commands cannot find the scripts.

## 7. Operational security

This setup makes the always-on host reachable from outside. Observe the following.

- Use an authenticated means of reaching the host over the network. When you expose SSH, allow only key authentication, and disable password authentication.
- Do not leave API keys, SSH private keys, tailnet names, and the like in the scrollback of the terminal or in the command history.
- Treat the authentication state of agents as a secret. Do not write it in the repository or configuration files.
- Do not use options that widen the permissions of agents (allowing all tools, skipping permission checks, or full access) in normal operation. Build the boundary with worktrees, protected settings, and the commit allowlist. See the [[specdojo:exec-config-guide|exec Configuration Guide]] for details.

Because the host is kept always on, updating and monitoring the host itself are the responsibility of the user.

## 8. Choosing not to use this setup

An always-on host is not required. It is unnecessary in the following cases.

- You do not use `routine`, and run `exec run` each time you need it
- You can keep the terminal open until completion at every execution
- You use only `register`, and do not run agents

Filing, status transitions, and rebuilding of generated files with `register` all complete in a short time, so they do not assume this setup.
