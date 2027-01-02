---
specdojo:
  id: specdojo:environment-setup-guide
  type: guide
  status: draft
  translated_from:
    locale: ja
    source_hash: def6782c9dba34c34848a9e43a25b22e1b3f5c814ccd6be5c331b118fa36a55c
    date: "2027-01-02"
---

# Environment Setup Guide

This guide installs the tools you need before running SpecDojo, step by step for each environment. Finish the chapter for your environment and "Common settings and checks", and you will be ready to run `npx specdojo init`.

**Audience**

- People who are new to SpecDojo and are about to install the required tools on macOS, Linux, or Windows, or for a Dev Container

**What you will learn from this document**

- How to choose an environment, how to install and check the tools for each one (Git, Node.js and npm, an agent CLI, and tmux, Docker, and the Dev Container CLI only when needed), and where people tend to get stuck

**What to read next**

- When you are ready, go on to "Installation and starting the orchestrator" in the [[specdojo:quick-start-guide|Quick Start Guide]].
- To use a Dev Container on an always-on host, see the [[specdojo:remote-host-development-guide|Always-On Host Operation Guide]].

## 1. Choose an environment

| Environment        | When it fits                                                                              | Terminal for the commands                    | Chapter to follow  |
| ------------------ | ----------------------------------------------------------------------------------------- | -------------------------------------------- | ------------------ |
| macOS              | You work directly on a Mac                                                                | Terminal                                     | macOS              |
| Linux              | You work directly on Linux                                                                | A Linux terminal                             | Linux              |
| WSL                | You are on Windows and also want tmux or the Claude Code sandbox                          | PowerShell to set up, then a WSL terminal    | WSL                |
| Windows (Git Bash) | You cannot install WSL, or you want to use Windows tools and repositories as they are     | PowerShell to install, then Git Bash         | Windows (Git Bash) |
| Dev Container      | You want to separate where agents run from your machine, or share tool versions in a team | A host terminal and one inside the container | Dev Container      |

If you are unsure on Windows, choose WSL. Git Bash has no tmux, and the Claude Code sandbox works only on WSL 2 (not on native Windows or WSL 1). WSL and Git Bash are separate environments, so Node.js, Git settings, and agent logins set up in one are not available in the other.

A Dev Container is optional. Even if you use one, you run the first `init` on the host, so start by preparing the host. Go through the chapter for your host OS, the Git and agent CLI sections of "Common settings and checks", and then the "Dev Container" chapter.

> [!NOTE]
> The installation commands were checked against the official instructions on 2026-12-25 (Claude Code, WSL, and the Dev Container CLI; Codex and OpenCode on 2026-12-04; Copilot and Antigravity on 2026-12-28). Only two things were checked on a real machine: installing the Dev Container CLI with npm on Linux (arm64), and `npx specdojo doctor` inside a Linux container. The steps for macOS, WSL, and Windows (Git Bash), and the other steps for Linux, have not been run through on a real machine in the order given here.

## 2. macOS

Run all commands in Terminal.

### 2.1. Prerequisites

- macOS 13 or later (a Claude Code requirement).
- Homebrew (<https://brew.sh/>). Its installation may ask for an administrator password.

### 2.2. Install

1. Install Git.

   ```bash
   brew install git
   ```

2. Install Node.js 22.17 or later and npm. On <https://nodejs.org/en/download>, choose macOS and nvm, and follow the steps shown.
3. Install an agent CLI. This example installs Claude Code. For other CLIs, see "Install an agent CLI and sign in".

   ```bash
   curl -fsSL https://claude.ai/install.sh | bash
   ```

4. Install tmux only if you want sessions to survive closing the terminal.

   ```bash
   brew install tmux
   ```

### 2.3. Check

Reopen Terminal, then run these.

| Command            | Expected result                                        |
| ------------------ | ------------------------------------------------------ |
| `git --version`    | Prints a version                                       |
| `node --version`   | `v22.17.0` or later                                    |
| `npm --version`    | Prints a version                                       |
| `claude --version` | Prints a version (for example `2.1.211 (Claude Code)`) |
| `tmux -V`          | Prints a version (only if you installed tmux)          |

Then go on to "Common settings and checks".

### 2.4. Where people get stuck

- If you see `command not found: claude`, reopen the terminal. If that does not help, the installation directory is not on your `PATH`; follow the [official fix](https://code.claude.com/docs/en/troubleshoot-install#verify-your-path).
- If `npm install -g` fails with `EACCES` (missing permissions), do not add `sudo`. Use Node.js installed with nvm, or follow the [official npm fix](https://docs.npmjs.com/resolving-eacces-permissions-errors-when-installing-packages-globally).

## 3. Linux

Run all commands in a Linux terminal. `apt` is the example for Ubuntu and Debian; on other distributions, use the matching package manager.

### 3.1. Prerequisites

- An [environment that Claude Code supports](https://code.claude.com/docs/en/setup#system-requirements), such as Ubuntu 20.04 or later, or Debian 10 or later.
- A user who can use `sudo`.

### 3.2. Install

1. Install Git, and `curl` for the installation steps (administrator permissions required).

   ```bash
   sudo apt update
   sudo apt install git curl
   ```

2. Install Node.js 22.17 or later and npm. On <https://nodejs.org/en/download>, choose Linux and nvm, and follow the steps shown.
3. Install an agent CLI. This example installs Claude Code. For other CLIs, see "Install an agent CLI and sign in".

   ```bash
   curl -fsSL https://claude.ai/install.sh | bash
   ```

4. Install tmux only if you want sessions to survive closing the terminal.

   ```bash
   sudo apt install tmux
   ```

### 3.3. Check

Reopen the terminal, then run these.

| Command            | Expected result                                        |
| ------------------ | ------------------------------------------------------ |
| `git --version`    | Prints a version                                       |
| `node --version`   | `v22.17.0` or later                                    |
| `npm --version`    | Prints a version                                       |
| `claude --version` | Prints a version (for example `2.1.211 (Claude Code)`) |
| `tmux -V`          | Prints a version (only if you installed tmux)          |

Then go on to "Common settings and checks".

### 3.4. Where people get stuck

- Node.js installed with `apt` can be older than 22.17. If `node --version` shows an old version, reinstall it with the nvm steps on the official page.
- To connect product repositories to SpecDojo, you need Git 2.38 or later. If `git --version` shows an older version, install a newer one as described on the [official Git page](https://git-scm.com/downloads/linux).
- Fix `claude: command not found` and `EACCES` from `npm install -g` as described in "Where people get stuck" for macOS.

## 4. WSL

You use Linux inside WSL. You need Windows PowerShell only for the first setup; after that, run commands in a WSL terminal.

### 4.1. Prerequisites

- Windows 10 version 2004 (build 19041) or later, or Windows 11.
- Administrator permissions on Windows, and time for a restart.

### 4.2. Install WSL

1. Right-click PowerShell, open it with "Run as administrator", and run the following. By default, it installs Ubuntu on WSL 2.

   ```powershell
   wsl --install
   ```

2. Restart Windows.
3. Open Ubuntu from the Start menu, and follow the prompts to choose a Linux user name and password. You use this password later for `sudo`.
4. Check the version in PowerShell (administrator not needed). You are done if `VERSION` is `2` in the Ubuntu row.

   ```powershell
   wsl -l -v
   ```

### 4.3. Install the tools

From here on, run commands in the WSL (Ubuntu) terminal. Git, Node.js, and agent CLIs installed on the Windows side are not used.

1. Install Git, and `curl` for the installation steps.

   ```bash
   sudo apt update
   sudo apt install git curl
   ```

2. Install Node.js 22.17 or later and npm. On <https://nodejs.org/en/download>, choose Linux and nvm, and follow the steps shown.
3. Install an agent CLI. This example installs Claude Code. For other CLIs, see "Install an agent CLI and sign in".

   ```bash
   curl -fsSL https://claude.ai/install.sh | bash
   ```

4. Install tmux only if you want sessions to survive closing the terminal.

   ```bash
   sudo apt install tmux
   ```

5. Create a directory for your working trees in the Linux home directory.

   ```bash
   mkdir -p ~/src
   ```

### 4.4. Check

Reopen the WSL terminal, then run these.

| Command            | Expected result                                               |
| ------------------ | ------------------------------------------------------------- |
| `git --version`    | Prints a version                                              |
| `node --version`   | `v22.17.0` or later                                           |
| `npm --version`    | Prints a version                                              |
| `which node npm`   | Neither path starts with `/mnt/c/` (they are the Linux tools) |
| `claude --version` | Prints a version (for example `2.1.211 (Claude Code)`)        |
| `tmux -V`          | Prints a version (only if you installed tmux)                 |

Then go on to "Common settings and checks".

### 4.5. Where people get stuck

- If `wsl --install` only shows help text, WSL is already installed. Find a name with `wsl --list --online`, and install a distribution with `wsl --install -d <DistroName>`. If it hangs at 0.0%, use `wsl --install --web-download -d <DistroName>` ([official instructions](https://learn.microsoft.com/en-us/windows/wsl/install)).
- If `VERSION` is `1`, run `wsl --set-version <Distro> 2` in PowerShell. The Claude Code sandbox does not work on WSL 1.
- Do not put working trees under `/mnt/c` (the Windows side). It is slow and prone to file permission problems; `doctor` warns about it too.
- If `which node` starts with `/mnt/c/`, you are using Node.js from the Windows side. Install Node.js again inside WSL.
- For the Git version, `claude: command not found`, and `EACCES` from `npm install -g`, see "Where people get stuck" for Linux.

## 5. Windows (Git Bash)

You use Git Bash, which comes with Git for Windows, without installing WSL. Only the Claude Code installation uses PowerShell; run the other commands in Git Bash.

### 5.1. Prerequisites

- Windows 10 version 1809 or later (a Claude Code requirement).
- A user who can run installers. The Git and Node.js installers may ask for administrator approval.
- tmux is not available. If you want sessions to survive, choose WSL.

### 5.2. Install

1. Install Git for Windows from <https://gitforwindows.org/>. Git Bash comes with it.
2. Install Node.js 22.17 or later with the Windows installer from <https://nodejs.org/en/download>. npm comes with it.
3. Install an agent CLI. This example installs Claude Code; run it in **PowerShell** (administrator not needed). For other CLIs, see "Install an agent CLI and sign in".

   ```powershell
   irm https://claude.ai/install.ps1 | iex
   ```

4. Open a new **Git Bash** window, and set up long paths and line endings. Run this once, before you clone an existing repository.

   ```bash
   git config --global core.longpaths true
   git config --global core.autocrlf false
   ```

   Line endings are left to the `.gitattributes` that `init` places.

### 5.3. Check

Run these in Git Bash.

| Command                              | Expected result                                        |
| ------------------------------------ | ------------------------------------------------------ |
| `git --version`                      | Prints a version                                       |
| `node --version`                     | `v22.17.0` or later                                    |
| `npm --version`                      | Prints a version                                       |
| `claude --version`                   | Prints a version (for example `2.1.211 (Claude Code)`) |
| `git config --global core.longpaths` | `true`                                                 |
| `git config --global core.autocrlf`  | `false`                                                |

Then go on to "Common settings and checks".

### 5.4. Where people get stuck

- If you see `'irm' is not recognized`, you are in Command Prompt (CMD), not PowerShell. Open PowerShell instead.
- If a command is not found right after installation, close the terminals that were already open and open Git Bash again.
- If you installed Git for Windows somewhere other than the default location, the `Git Bash` line of `doctor` may say that `bash.exe` cannot be used. Set the environment variable `SPECDOJO_GIT_BASH` to the absolute path of `bash.exe`. For the search order, see "Startup on Windows" in the [[specdojo:exec-config-guide|exec Configuration Guide]].
- Keep repositories and worktrees in a shallow location (for example `C:\ws\app`), because files may fail to be created when paths are long.

`core.longpaths` affects only Git ([Git for Windows FAQ](https://github.com/git-for-windows/git-for-windows.github.io/blob/main/content/faq.md)). You also need it when you create an exec worktree in a repository that contains old, long run records. If path length still causes failures, change the Windows setting too. This needs **administrator permissions**, and a restart may be required. Do one of the following.

- Set `LongPathsEnabled` (DWORD) under the registry key `HKEY_LOCAL_MACHINE\SYSTEM\CurrentControlSet\Control\FileSystem` to `1`.
- Enable the group policy "Computer Configuration → Administrative Templates → System → Filesystem → Enable Win32 long paths".

Applications also need to support long paths, so an editor or another tool may fail to open files even when Git can fetch them ([Microsoft's explanation of path length](https://learn.microsoft.com/en-us/windows/win32/fileio/maximum-file-path-limitation)). If you do not have administrator permissions, avoid the problem with a shallow layout and short track names. The track name becomes part of the schedule task IDs, which appear in the paths of run records. New task IDs longer than 28 characters are shortened automatically (see "Task ID" in the [[specdojo:schedule-design-guide|Schedule Design Guide]]).

## 6. Dev Container

You run `init` on the host to create `.devcontainer/`, and do the rest of the work inside the container.

### 6.1. Prerequisites

- You have finished the chapter for your host OS (macOS, Linux, WSL, or Windows) and the Git and agent CLI sections of "Common settings and checks". `doctor` also checks Node.js, Git, and an agent CLI on the host.
- On Windows, WSL is recommended as the host, but not required. You need WSL 2 only to use the script that enters tmux in the container from a terminal (it supports macOS, Linux, and WSL 2). If you only open the container in VS Code, you can also choose Git Bash as the host.

### 6.2. Install the tools on the host

1. Install Docker as described at <https://docs.docker.com/get-docker/>. The installation needs administrator permissions and may ask for a restart.
   - macOS and Windows: install Docker Desktop and start it. To use it from WSL, enable the WSL integration for your distribution in the Docker Desktop settings.
   - Linux: install Docker Engine, and add your user to the `docker` group ([official instructions](https://docs.docker.com/engine/install/linux-postinstall/)).
2. Install one of these, depending on how you open the container.
   - To open it in VS Code: install VS Code (<https://code.visualstudio.com/>) and its Dev Containers extension.
   - To start it from a terminal: install the Dev Container CLI in a host terminal.

     ```bash
     npm install -g @devcontainers/cli
     ```

### 6.3. Check on the host

Run these in a host terminal.

| Command                  | Expected result                                                |
| ------------------------ | -------------------------------------------------------------- |
| `docker --version`       | Prints a version                                               |
| `docker info`            | Prints the `Server` information without an error               |
| `devcontainer --version` | Prints a version (only if you installed the Dev Container CLI) |

After installing SpecDojo, check everything at once with `npx specdojo doctor --devcontainer`. A missing Dev Container CLI is a warning (`[!!]`); you can go on if you open the container only in VS Code.

Once you finish "Check with doctor" on the host, you can run `npx specdojo init` there. For the options that create `.devcontainer/` and how to open the container, see "Environment patterns" in the [[specdojo:quick-start-guide|Quick Start Guide]].

### 6.4. Check inside the container

The container that `init` creates includes Node.js, Git, and the CLI of the provider you chose (Claude Code, Codex, Copilot, OpenCode, or Antigravity). The agent login is separate from the host, so after opening the container, do the following in **a terminal inside the container**.

1. Check the Git name and email in "Common settings and checks", and set them if they are missing.
2. Start the agent CLI and sign in. The login is kept in a named volume and survives rebuilding the container. If the CLI is not found, install it with the command that `npx specdojo doctor` shows (put `sudo` before npm inside the container).
3. Run `npx specdojo doctor`.

### 6.5. After creating the container

#### 6.5.1. Commit devcontainer-lock.json

`.devcontainer/devcontainer-lock.json` is a [lockfile](https://github.com/devcontainers/spec/blob/main/docs/specs/devcontainer-lockfile.md) that records, for each Feature in `devcontainer.json`, the resolved version, download location, and checksum. Since version 0.87.0, the Dev Container CLI creates it by default on `build` and `up`. Commit it together with `devcontainer.json` so that a rebuilt container uses the same Feature versions.

#### 6.5.2. View the product's development server in a browser outside the container

The `devcontainer.json` that `init` creates publishes only port 5173 of the container (for the number on the host, see "Host port of the docs site"). A port such as 4321, the Astro default, may not open in the host browser as is. Use one of the following. In both cases, start the server with `--host`.

- Use the published port 5173 (example for Astro or Vite). The SpecDojo docs site also uses 5173, so you cannot run both at the same time.

  ```bash
  npm run dev -- --host --port 5173
  ```

- Add the port to `appPort` in `.devcontainer/devcontainer.json` and recreate the container ("Dev Containers: Rebuild Container" in VS Code, or `devcontainer up --workspace-folder . --remove-existing-container` with the CLI).

  ```json
  "appPort": ["127.0.0.1:${localEnv:SPECDOJO_DOCS_PORT:5173}:5173", 4321]
  ```

After you add a port, `update` and `doctor` report `devcontainer.json` as a difference in a modified copy. To keep it, record the reason as described in "Differences kept on purpose" in the [[specdojo:command-reference-setup|CLI Command Reference (Setup and Settings)]].

#### 6.5.3. Prepare package.json first for a new site

`package.json` is a protected file that the executor of `exec run` can neither create nor change. Scaffolding a new site therefore cannot be completed with `exec run` alone. Have the orchestrator (or yourself) prepare and commit `package.json` first, then leave the rest to `exec run`. The same applies without Dev Container. For the scope of the protection, see "Guard against changes to settings used by the parent runner and to the Git state" in the [[specdojo:exec-config-guide|exec Configuration Guide]].

#### 6.5.4. Host port of the docs site

The generated `devcontainer.json` does not contain the number on the host. It is decided when the container is created, and does not change until the container is recreated. The port inside the container stays 5173, and it is published on `127.0.0.1` only.

```json
"appPort": ["127.0.0.1:${localEnv:SPECDOJO_DOCS_PORT:5173}:5173"]
```

| How the container is created                            | Port on the host                                                                                        |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| The host script (`.specdojo/host/devcontainer-tmux.sh`) | The `SPECDOJO_DOCS_PORT` environment variable. If it is not set, the first free port from 5173          |
| Directly, with `devcontainer up` or VS Code             | The `SPECDOJO_DOCS_PORT` environment variable. If it is not set, 5173, without checking that it is free |

The host script is written by `init --devcontainer` in setups that include tmux, or by `npx specdojo devcontainer host-script`. Run the following on the host. It chooses the port, creates the container, shows the URL to open, and then enters tmux in the container. You can read the message again after you leave tmux (`Ctrl-b d`).

```bash
bash .specdojo/host/devcontainer-tmux.sh .
```

To always use the same port, for example for SSH forwarding, do one of the following. Both take effect the next time the container is created.

- Only on your host: write `export SPECDOJO_DOCS_PORT=5183` in the wrapper on the host (`~/bin/specdojo-tmux.sh`), or put `SPECDOJO_DOCS_PORT=5183` before the command. If you write it in the common settings of your shell, every repository gets the same port and they collide.
- Shared in the repository: fix `appPort`, as in `["127.0.0.1:5183:5173"]`. When you create the files, you can also specify it with `--devcontainer-port` (`init`) or `--host-port` (`devcontainer scaffold`).

A `devcontainer.json` created with version 0.23.5 or earlier has a fixed port, and updating SpecDojo does not change it. To switch to choosing a free port:

1. Update the host script with `npx specdojo update --files-only`.
2. In `appPort` of `.devcontainer/devcontainer.json`, replace the value that publishes port 5173 of the container with the form above. If the label in `portsAttributes` ends with `(host port <number>)`, remove it and the space before it.
3. Check that nothing is running in the container, and remove it with `docker rm -f <container ID>` (find the ID with `docker ps -a`). Files that exist only inside the container are lost. The repository and the named volumes are kept.
4. Create the container with the host script. If you use `LocalForward` of SSH, change it to the line that is shown.

#### 6.5.5. Startup fails because a host port is taken

When the port on the host is already used, the container fails to start with an error like this. It happens when the port is fixed, when you created the container directly, or when something took the port while the container was stopped.

```text
Bind for 127.0.0.1:5173 failed: port is already allocated
```

Stop what uses the port, or recreate the container as follows.

1. If the port is fixed, change `appPort` to a free port, or to the form in "Host port of the docs site".
2. If you use the host script, remove the container with the command it shows, and run the script again. The script never removes a container by itself.
3. If you do not use the host script, pass a free port with the CLI, as in `SPECDOJO_DOCS_PORT=5183 devcontainer up --workspace-folder . --remove-existing-container`. In VS Code, use "Dev Containers: Rebuild Container".

#### 6.5.6. Add a provider later

When `.devcontainer/` already exists, adding a provider with `init` or `config scaffold` does not change the container settings. A container created for Copilot with version 0.23.3 or earlier also lacks the CLI and the storage for the login, so update it with the same steps.

1. Commit the current `.devcontainer/` and `.vscode/extensions.json`, because the next step overwrites them.
2. Create the files again with every provider you use. Add the options you chose before, such as `--preset` (the default of `init --devcontainer` is `recommended`).

   ```bash
   npx specdojo devcontainer scaffold --force --provider claude,copilot --preset recommended
   ```

3. Check `git diff`, and restore your own changes.
4. Rebuild the container: "Dev Containers: Rebuild Container" in VS Code, or `devcontainer up --workspace-folder . --remove-existing-container` with the CLI.

### 6.6. Where people get stuck

- If startup fails because a host port is taken, see "Startup fails because a host port is taken".
- If `docker --version` works but `docker info` fails, Docker is not running or your user has no permission. Start Docker Desktop. On Linux, sign in again after adding your user to the `docker` group.
- If `docker` is not found in WSL, check the WSL integration in Docker Desktop.
- If the Dev Container CLI cannot be installed with npm, you can use the install script in the [official README](https://github.com/devcontainers/cli) on Linux and macOS.
- The parent directory of the repository is visible from the container. Do not put files you want to hide from the container in the same parent directory.
- tmux runs inside the container, so the host does not need it. Only if you also use tmux on the host, install it as in the chapter for your host OS and check with `npx specdojo doctor --devcontainer --tmux`.

## 7. Common settings and checks

In every environment, do this in the terminal where you work (inside WSL for WSL, Git Bash for Windows, and both the host and the inside of the container for a Dev Container).

### 7.1. Set the Git name and email

Replace the example name and email with your own.

```bash
git config --global user.name "Your Name"
git config --global user.email "you@example.com"
```

You are done if `git config --get user.name` and `git config --get user.email` print the values you set.

### 7.2. Install an agent CLI and sign in

Install at least one CLI of the providers you use for the orchestrator and the executor. If you installed Claude Code with the steps in your chapter, you only need to sign in.

| CLI         | Installation with npm                                      | Sign in                                                                                                               | Official instructions                                                                                          |
| ----------- | ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Claude Code | `npm install -g @anthropic-ai/claude-code@latest`          | Start `claude` and follow the browser sign-in prompts. To sign in again, use `/login` inside the session              | <https://code.claude.com/docs/en/setup>, <https://code.claude.com/docs/en/quickstart>                          |
| Codex       | `npm install -g @openai/codex`                             | Start `codex`, select "Sign in with ChatGPT", and follow the prompts                                                  | <https://github.com/openai/codex#installing-and-running-codex-cli>, <https://developers.openai.com/codex/cli/> |
| OpenCode    | `npm install -g opencode-ai`                               | Start `opencode`, select a provider with `/connect`, and follow its authentication steps, such as entering an API key | <https://opencode.ai/docs/>                                                                                    |
| Copilot     | `npm install -g @github/copilot`                           | Start `copilot` and follow the `/login` prompts                                                                       | <https://docs.github.com/en/copilot/how-tos/set-up/install-copilot-cli>                                        |
| Antigravity | None (use the install script in the official instructions) | Start `agy` and follow the browser sign-in prompts                                                                    | <https://antigravity.google/docs/getting-started>, <https://antigravity.google/docs/cli/install>               |

- Do not use `sudo` for npm installations (except inside the Dev Container).
- If you installed Claude Code with npm 12 and `claude` does not run, switch to the install script in your chapter, or follow the [official fix](https://code.claude.com/docs/en/troubleshoot-install#fix-an-npm-12-install).

If you are preparing the host of a Dev Container, go to the "Dev Container" chapter now, finish it through "Check on the host", and then come back to `doctor` below.

### 7.3. Check with doctor

Run `doctor` in the project repository after you have followed "Preparing the workspace and installing" in the [[specdojo:quick-start-guide|Quick Start Guide]] up to `npm install --save-dev specdojo`, and before `npx specdojo init`.

| Environment                      | Command                              |
| -------------------------------- | ------------------------------------ |
| Neither tmux nor a Dev Container | `npx specdojo doctor`                |
| tmux on macOS, Linux, or WSL     | `npx specdojo doctor --tmux`         |
| The host of a Dev Container      | `npx specdojo doctor --devcontainer` |
| Inside the container             | `npx specdojo doctor`                |

If the last line is as follows, you can go on to `init`.

```text
All required prerequisites are in place.
```

An `[NG]` line is a missing requirement. Follow the `->` hint below it, and run the command again. `[!!]` is a warning; you can still run `init`. `[--]` is for reference, such as the environment you are using; you do not need to do anything.

`doctor` does not check agent logins or API access. Before `init`, start the CLI you chose and finish signing in.
