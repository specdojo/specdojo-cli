---
specdojo:
  id: specdojo:quick-start-guide
  type: guide
  status: draft
  translated_from:
    locale: ja
    source_hash: 6607751ba69c8e33af832127d74c6ff4fd21a5700376ccee9aa08008c8c3439b
    date: "2027-01-01"
---

# Quick Start Guide

This guide walks through SpecDojo as one continuous story, driven by conversations with the orchestrator: installing SpecDojo, setting up the managed repository and Git flow, filing items in the register and running them with AI, creating deliverables with a schedule that starts from an epic, and registering a routine.

The guide uses a website product repository, `../landing-page`, as the running example. The todos, issues, and decisions shown here are examples for this guide, not facts about a real project.

Each step has the same structure:

1. **Prerequisites**: what you need before the operation
2. **Conversation**: a dialogue between you and the orchestrator (checking for missing information, proposing, approving, and running)
3. **Results and where to check them**: the files the operation creates or updates, and how to verify them
4. **Collapsed commands and configuration diffs**: CLI commands and configuration diffs folded into `<details>`

> [!NOTE]
> The orchestrator never decides project facts such as owners, due dates, or which option to adopt on its own. It always asks or proposes, and acts only after you explicitly approve.

**Audience**

- Developers and operators who are new to SpecDojo and want to try the whole flow once: filing work, running it with AI, scheduling, and routine operation

**What you will learn from this document**

- Installing SpecDojo in a project repository, and setting up the managed repository (`../landing-page`) and Git flow branch rules
- Filing a feature (todo), a bug investigation (issue), and a choice between approaches (decision) in the register, and running them in isolation with AI
- Creating deliverables systematically with a schedule, from filing an epic through creating the deliverables catalog (`dct-*.yaml`) and the strategy
- Registering periodic runs with a routine and wiring them into cron or CI

**What to read next**

- For register item types and state transitions, see the [[specdojo:register-operation-guide|Register Operation Guide]].
- For starting the orchestrator and its safety design, see the [[specdojo:orchestrator-operation-guide|Orchestrator Operation Guide]].
- For isolated runs, see the [[specdojo:exec-worktree-guide|exec worktree Operation Guide]]; for branch rules, see the [[specdojo:branch-workflow-guide|Branch Workflow Guide]].

## Prerequisites

You can start when you have the following.

- Node.js 22.17 or later with npm, and Git
- Your Git name and email (`user.name` and `user.email`) set
- The agent CLI of the provider you use for the orchestrator and the executor (each CLI, if you assign different providers), signed in

If you are not there yet, follow the chapter for your environment (macOS, Linux, WSL, Git Bash on Windows, or a Dev Container) from top to bottom in the [[specdojo:environment-setup-guide|Environment Setup Guide]].

## 1. Installation and starting the orchestrator

To keep deliverable updates, register state transitions, and run records out of the product's Git history, SpecDojo uses a **separate-repository layout (Detached Unit)** by default.

```text
landing-page-workspace/
├── landing-page/                    # Existing product repository (the website)
├── landing-page-specdojo/           # SpecDojo project repository
└── landing-page-specdojo-worktrees/ # Per-task worktrees
```

### 1.1. Preparing the workspace and installing

On Windows, keep the clone location and the exec worktree location shallow (for example `C:\ws\app`), and check the absolute path including a long user name or app name. Relative paths of run records are checked against a guideline of 160 characters, but existing long records remain. For the calculation and the exclusions, see the [[specdojo:plan-result-lifecycle-guide|plan/result Life Cycle Guide]]; for the Git and Windows settings that allow long paths, see "Windows (Git Bash)" in the [[specdojo:environment-setup-guide|Environment Setup Guide]].

#### Prerequisites

- The workspace directory contains the existing product repository `landing-page/`.
- You meet the "Prerequisites" at the beginning. You can check them with `npx specdojo doctor` after `npm install` and before `init` in the commands below.

#### Install and start commands

Create a project repository next to the product repository, install SpecDojo, and answer the `init` questions.

```bash
mkdir -p landing-page-workspace
cd landing-page-workspace
# Create the project repository next to the existing product, landing-page
mkdir landing-page-specdojo
git -C landing-page-specdojo init -b main
cd landing-page-specdojo
npm init -y
npm install --save-dev specdojo
npx specdojo init
# Do not commit yet. Add the project settings in the conversation first, then commit them to main together with the foundation
```

The interactive `init` asks only three questions: language, provider, and nickname (values in `[]` are defaults). The default language comes from the language of your terminal (`LC_ALL`, `LC_MESSAGES`, `LANG`); it is `en` unless that is Japanese. The language you answer is used for the rest of the questions and output, for the kata, and for the text the CLI writes.

```text
Language (ja / en) [en]: en
Orchestrator providers (...) [codex]: claude
Your nickname [owner]: owner
```

No project, register, or list of people is created at this point. `projects` in the shared settings is empty, and your nickname is saved as `user.nickname` in `.specdojo/specdojo.local.config.json`, which Git does not track.

The settings for having agents do work (the agent member list `.specdojo/agent-members.yaml`, the launch settings `.specdojo/exec-defaults.yaml`, the agent definitions and permission settings, and the skills) are placed for every provider, so that you do not have to add settings again when you use another provider later. Work assignments and start scripts are created only for the provider you chose. Agents of the other providers do not run unless you name them, and you do not need to install their CLIs.

When you start the orchestrator, it sees that there is no project yet, and proceeds in the following order.

1. It asks whether you handle only one project, or have a coordinator bring several projects together. When in doubt, start with one project. You can add a coordinator later. To bring several projects together, continue with "Using a coordinator from the first setup" in the [[specdojo:coordinator-orchestrator-guide|Coordinator Orchestrator Design Guide]].
2. It asks for the project ID and name, the product repository to change (you can also connect it later), and whether you publish the project, and adds the project to the settings with `npx specdojo project add`. This writes only the settings, and creates no project documents.
3. You commit the foundation and the settings to `main` as the first commit. The orchestrator does not commit to `main`.
4. It creates the integration branch of the project (the branch that collects register entries and the results of the work; `project/<project-id>/develop` by default) from `main`, switches to it, creates the register, the list of people, and the role definitions with `npx specdojo project prepare`, and commits them.

The settings are kept on `main`, and the project documents and the register on the integration branch. The list of people uses your saved nickname. The role definitions (`pm-roles.yaml`) assign all eight standard roles to the first person. You can remove the roles you do not use later. Delegation to agents and the development environment are set up later in the conversation, when you need them.

To proceed by hand, run the following.

```bash
npx specdojo project add --project prj-0001 --name "Landing page improvements" --no-sync
git add . && git commit -m "chore: initialize SpecDojo"
git switch -c project/prj-0001/develop main
npx specdojo project prepare --project prj-0001
git add . && git commit -m "chore: prepare prj-0001"
```

The standard is to synchronize register entries to a remote (`sync`). When you answer whether you publish the project, it is written in the settings with `--sync` instead of `--no-sync`. Use a private repository for a project you do not publish, and a public one for a project you publish. You create the repository and push `main` yourself after the first commit, following the guidance of the orchestrator. If you want to develop only locally, or cannot prepare a remote right away, say so and you can go on without synchronization. For the steps, the cautions for a public repository, and how to enable it later, see "Introducing synchronization" in the [[specdojo:register-operation-guide|Register Operation Guide]].

When you add another project to this repository, run `npx specdojo project add` on a branch cut from `main`, merge the change of the settings into `main`, and then prepare the integration branch and the working tree with `npx specdojo project prepare`. The new project then starts without the unfinished records of the earlier one. When the settings of the first project exist only on its integration branch, bring them into `main` first. For the steps, see "Adding a second or later project" in the [[specdojo:branch-workflow-guide|Branch Workflow Guide]]. In a repository started with `git init -b develop`, `init` and `config init` write `"integration_branch": "develop"` in the settings, and `develop` serves as the integration branch as it is. For how to choose, see "Branches in a separate-repository setup" in the [[specdojo:git-branching-standard|Git Branching Standard]].

To have another provider do work later as well, add it as follows. This example adds Codex.

```bash
npx specdojo config scaffold --provider codex
```

This adds only what is missing from the agent settings and the start scripts, and does not change the member list and assignments you have edited. Agents of the new provider become the fallback (`fallback_executor_by` and `fallback_reporter_by`) of assignments that have no fallback yet. To change the agents you mainly use, edit `routing` in `.specdojo/exec-defaults.yaml`. For details, see "Adding a provider to use" in the [[specdojo:exec-config-guide|exec Configuration Guide]].

If a repository started with `init` of an earlier version has no agent member list and `exec-defaults.yaml`, create them with `npx specdojo init --exec --provider <name> --project <project-id>`. Check these settings also when `exec run` stops with `agent nickname not found in agent-members.yaml`. For an existing project, the command leaves the settings unchanged and creates only the missing files in the locations given in the settings. If the project does not exist yet, it also creates the project, the register, and the list of people with your saved nickname. The `claude-executor` shown in the guidance at the end of `init` is an alias in that list; `exec run --dry-run` shows the agent it points to (`sonnet-executor`).

To set up everything at once, you can still use `npx specdojo init --yes --project prj-0001 --name "Landing page improvements" --nickname owner --provider claude` (adding `--exec` gives the same result). With `--project` or `--yes`, it creates the project without asking questions, and saves the name given with `--nickname` in the list of people and in your local settings. If the integration branch does not exist yet, the "Next steps" at the end tell you to commit the shared settings and the foundation, create the integration branch and switch to it, and commit the project documents there. In this case too, the project documents stay out of `main`. You can also pass options such as `--catalog`, `--devcontainer`, `--lefthook`, and `--kata-locale`.

If you create Git hooks, they format and check documents and check run records for credentials before each commit, and check where run records are placed before each push. The check that rejects pushes to main is added only when you pass `--protect-main`. The GitHub Actions workflow is not asked about; it is created only when you pass `--github-actions`. To add them later, use `npx specdojo config scaffold --lefthook` and `npx specdojo config scaffold --github-actions`. For details, see `config scaffold` in the [[specdojo:command-reference-setup|CLI Command Reference (Setup and Settings)]].

When initialization finishes, it shows the orchestrator start script for the provider you chose. Start the orchestrator with:

```bash
npm run orch:opus
```

Depending on the provider, `npm run orch:sonnet`, `npm run orch:sol`, `npm run orch:opencode`, and others are available. A repository without `package.json` cannot get start scripts, so `init` shows a start command of the form `npx specdojo orchestrator launch --provider claude -- …` instead. For details, see the [[specdojo:orchestrator-operation-guide|Orchestrator Operation Guide]].

For Claude Code, `orch:opus:attach` and `orch:sonnet:attach` are also added. Unlike `orch:opus` and `orch:sonnet`, which use `launch`, `attach` (experimental) notifies you during the dialogue of changes such as requests in the register.

#### Conversation

After it starts, a session with the orchestrator begins in the terminal.

```chat
You: I've installed SpecDojo. I'd like to get this project going.

Orchestrator: This repository has no project settings yet. Do you handle only one project, or do you want a coordinator to bring several projects together? If you are not sure, I suggest one project. You can add a coordinator later.

You: Only one.

Orchestrator: A project ID is `prj-` followed by a number of four or more digits; I suggest `prj-0001`. The name can be any name that is easy to understand. The ID goes into the records, so it is not changed later; you can change the name later. Is this ID fine? Please also tell me the name and, if you have decided, the product repository to change.

You: The ID is fine. The name is Landing page improvements. I'll connect the repository later.

Orchestrator: We'll prepare a remote repository for the records. Will you publish the content of this project? If you are not sure, I suggest keeping it private. You can also work only locally.

You: I won't publish it.

Orchestrator: I've written the settings. Please review them and make the first commit to `main`. Then create an empty private repository, register it, and push. Tell me when you are done.
  `git add . && git commit -m "chore: initialize SpecDojo"`
  `git remote add origin <url>`
  `git push -u origin main`

You: Done.

Orchestrator: I'll create the integration branch `project/prj-0001/develop` from `main`, switch to it, create the list of people and the register with your saved nickname, owner, and commit them there. Is that fine?

You: Yes.

Orchestrator: I've committed them. I'll push the integration branch, and then create the branches for synchronizing the register. Here is the range I will push; please check it.

You: I've checked it. Go ahead.

Orchestrator: Synchronization is ready. What would you like to work on first?
```

The project name goes into the `title` of the human member roster, so edit it there to change the name. The roster is the file set by `members_path` in the settings (in this example, `docs/ja/projects/prj-0001/030-project-management/pm-members.yaml`). There is no command for changing the name, and no way to change the ID.

#### Results and where to check them

- The basic register structure is created under `docs/ja/projects/prj-0001/controls/project-register/`. `init` always places projects under `docs/ja/`, whatever language you chose, because that is its fixed default location; the files themselves are written in your language.
- Start scripts such as `orch:opus` are added to `package.json`.
- The integration branch `project/prj-0001/develop` is created; from then on, register entries and the results of the work are collected there.
- You can now talk to the orchestrator.

To upgrade SpecDojo, first check the plan with `npx @specdojo/update --dry-run`, then run `npx @specdojo/update`. The tool reads the migration notices and goes through the steps in order: those run with the old version, the changes to the settings, the installation, those run with the new version, and the check of the distributed copies. It stops and guides you where a person has to do the work. Use this form for the first upgrade from 0.18.x or earlier. From 0.19.0 on, `npx specdojo update` passes its arguments to the latest version of the same tool.

To check only the distributed files without upgrading, use `npx specdojo update --files-only`. With `--apply-unmodified`, copies you have not modified are updated, and files newly distributed by the new version are added, without questions. After an update, follow the guidance to restart running orchestrators and other processes, and check for remaining migrations with `npx specdojo doctor`. You can turn the notices into todos: check what would be filed with `npx specdojo notice apply --project <project-id> --dry-run`, then run it without `--dry-run`. For details, see `update` in the [[specdojo:command-reference-setup|CLI Command Reference (Setup and Settings)]].

If you use the same repository in several environments (another machine, a container, CI, and so on), keep them on the same SpecDojo version. An older version may be unable to read records or commit forms created by a newer one. Check the effects of each version in the section on migration notes of the [CHANGELOG](https://github.com/specdojo/specdojo-cli/blob/main/CHANGELOG.md), which is written in Japanese. To align the versions:

1. Let running runs finish.
2. Upgrade one environment with the steps above, then commit and share the changes to `package.json`, the lockfile, and the distributed files.
3. In the other environments, pull the changes, run `npm ci`, and confirm with `npx specdojo --version` that the version is the same.

#### Collapsed commands and configuration diffs

<details>
<summary>Commands to check the initial setup, and the directory layout (click to expand)</summary>

```bash
# List projects
npx specdojo project list

# Check the created register
ls -l docs/ja/projects/prj-0001/controls/project-register/
```

The generated initial layout:

```text
landing-page-specdojo/
├── .specdojo/
│   ├── agent-members.yaml
│   ├── exec-defaults.yaml
│   └── specdojo.config.json
├── docs/ja/projects/prj-0001/
│   ├── 030-project-management/
│   │   ├── pm-members.yaml
│   │   └── pm-roles.yaml
│   └── controls/
│       └── project-register/
│           └── generated/
└── package.json
```

The tree leaves out the agent definitions of each provider (`.claude/`, `.codex/`, `.opencode/`, `.github/agents/`, and `opencode.json`) and the permission settings (such as `.specdojo/claude/`). Filing the first item adds the item file and `events/` to `project-register/`.

</details>

### 1.2. Environment patterns

You set up a Dev Container and tmux in the conversation after the orchestrator starts. To set up everything at once, pass the options below to `init --yes`. There are seven combinations. For tool installation and doctor checks, see the [[specdojo:environment-setup-guide|Environment Setup Guide]].

| Pattern             | `init` answer / option                                           | What is created / how to enter                                                                                                                                      |
| ------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dev Container       | `--devcontainer --devcontainer-preset minimal`                   | `.devcontainer/`. Open it with "Dev Containers: Reopen in Container" in VS Code                                                                                     |
| Dev Container, tmux | `--devcontainer` (the recommended and full presets include tmux) | `.devcontainer/` and `.specdojo/host/devcontainer-tmux.sh`. For always-on hosts, see the [[specdojo:remote-host-development-guide\|Always-On Host Operation Guide]] |
| macOS               | Default (neither Dev Container nor tmux)                         | Use it directly in your local terminal                                                                                                                              |
| macOS, tmux         | `--tmux`                                                         | `.specdojo/host/local-tmux.sh`. Enter the session with `bash .specdojo/host/local-tmux.sh`                                                                          |
| WSL                 | Default                                                          | Use it directly in the WSL terminal                                                                                                                                 |
| WSL, tmux           | `--tmux`                                                         | `.specdojo/host/local-tmux.sh`. Enter the session with `bash .specdojo/host/local-tmux.sh`                                                                          |
| Windows, Git Bash   | `--no-tmux`                                                      | Use it directly in the Git Bash terminal. For steps and cautions, see "Using Windows and Git Bash"                                                                  |

Whatever the pattern, the goal for the first 10 minutes is to file your first todo and run it through an agent.

```bash
npx specdojo init --tmux            # you can also set this up in the conversation after starting
bash .specdojo/host/local-tmux.sh   # tmux patterns only; detach with Ctrl-b d
npm run orch:opus                   # ask the orchestrator to "file the first todo and run it"
```

- With the tmux patterns, the orchestrator and any `exec run` started inside the session keep running even if you close the terminal or lose the connection. Run the same script to re-enter.
- On WSL, keep the working tree in the Linux home directory (for example `~/src`).

### 1.3. Using Windows and Git Bash

You can use SpecDojo from Git Bash, which comes with Git for Windows, without installing WSL. First install the tools and set up Git for long paths and line endings, as described in "Windows (Git Bash)" in the [[specdojo:environment-setup-guide|Environment Setup Guide]].

```bash
npx specdojo init --yes --no-tmux   # Git Bash has no tmux, so do not use it
```

- `init` (and `config init`) places a `.gitattributes` that normalizes line endings in the working tree to LF (only `*.cmd`, `*.bat`, and `*.ps1` use CRLF). If a `.gitattributes` already exists, the `*` line is added before the existing lines, so specific entries such as `*.sln text eol=crlf` keep working. If you already have files checked out with CRLF, run `git add --renormalize .` once as shown, and commit.
- To prepare for long paths, keep the clone location and the worktree location shallow (see "Preparing the workspace and installing").
- When SpecDojo starts `.cmd` files such as `npm`, `specdojo`, and `markdownlint` on Windows, it goes through `cmd.exe`. Arguments that contain line breaks cannot be passed through `cmd.exe`, so pass multi-line text from a file, for example with `register add --section-file`.
- The agent `command_template` runs in `bash.exe` of Git for Windows, even when you start `specdojo` from PowerShell or `cmd.exe`. Single quotes, environment variables before a command, and `"$(cat)"` work the same way as on Linux and macOS. SpecDojo looks for `bash.exe` from the location of `git` and in the default installation folders. If it is not found, `doctor` and `exec run` explain how to install it and stop. If you installed it elsewhere, set the environment variable `SPECDOJO_GIT_BASH` to the absolute path of `bash.exe`. For details, see "Startup on Windows" in the [[specdojo:exec-config-guide|exec Configuration Guide]].
- Unlike agent commands, the steps of jobs and routines run in `cmd.exe` on Windows. For cautions on writing steps, see [[specdojo:job-sequence-guide|Examples of Sequential Jobs]].
- `orch:sol`, `orch:luna`, `orch:agy`, and `orch:agy-neon` added to `package.json` by earlier versions contain `"$(cat …)"`, so the instructions are not passed on Windows. For how to fix them, see "Using it on Windows" in the [[specdojo:orchestrator-operation-guide|Orchestrator Operation Guide]].
- The Claude Code and codex sandboxes behave differently on Windows than on Linux and macOS. Before delegating to an agent, run one `npx specdojo exec run --register <id>` on the real machine, and check that the agent cannot write outside the working tree and that the checks pass.

## 2. Managed repository and Git flow setup

### Prerequisites

- You are in a conversation with the orchestrator.
- The product repository `../landing-page` is a Git repository with `main` and `develop` branches.

### Conversation

Ask the orchestrator to connect the product repository and set Git flow rules. The orchestrator checks for missing information such as branch names and the integration strategy, and applies the settings after you choose.

```chat
You: I'd like to add ../landing-page next door as a managed repository and run it with Git flow branch rules.

Orchestrator: I'll connect ../landing-page as a product repository (repos) and set Git flow branch rules. Please confirm these settings:
  1. Integration branch (integration_branch): is develop fine? (Git flow separates main for production from develop for day-to-day integration)
  2. Work branch naming (branch_template): is feature/{topic} fine? (for example, feature/add-faq-section)
  3. Integration strategy (integration_strategy): ff (fast-forward) or merge (create a merge commit)? (ff is recommended because it keeps history linear)
  4. Commit subject rule (commit_subject_template): use the Conventional Commits format {type}({scope}): {title}?
  5. Dependency setup (setup): run npm ci for each tracked package-lock.json in isolated worktrees (install: true)?

You: Integration branch develop, work branches feature/{topic}, strategy ff, Conventional Commits subjects as proposed, and install: true for dependencies.

Orchestrator: Understood. I'll add the following to projects.prj-0001.repos in .specdojo/specdojo.config.json:
  - Repository name: landing-page
  - Path: ../landing-page
  - Integration branch: develop
  - Work branch rule: feature/{topic}
  - Integration strategy: ff
  - Commit subject: {type}({scope}): {title}
  - setup: { "install": true, "build": false }
  May I apply this change?

You: Yes, please apply it.

Orchestrator: Settings updated. landing-page is now a managed repository.
  I can generate a VS Code multi-root workspace (prj-0001.code-workspace) that opens the project and product repositories together. Shall I create it?

You: Yes, please.

Orchestrator: Created prj-0001.code-workspace. Open it in VS Code with "File > Open Workspace" to work on both repositories in one window.
```

### Results and where to check them

- The `repos` definition is saved in `.specdojo/specdojo.config.json`, and `../landing-page` is now managed by the project.
- `npx specdojo project list` shows the project ID and the resolved schedule and execution paths. It does not list repos.
- `prj-0001.code-workspace` is created, so you can open both repositories in VS Code at once.

### Collapsed commands and configuration diffs

<details>
<summary>repos configuration diff and CLI commands (click to expand)</summary>

Configuration diff in `.specdojo/specdojo.config.json`:

```json
{
  "projects": {
    "prj-0001": {
      "base_path": "docs/ja/projects/prj-0001",
      "project_register_path": "controls/project-register",
      "catalog_path": "010-deliverables-catalog",
      "schedule_path": "schedule",
      "execution_path": "execution",
      "members_path": "030-project-management/pm-members.yaml",
      "roles_path": "030-project-management/pm-roles.yaml",
      "routines_path": "routines",
      "jobs_path": "jobs",
      "repos": [
        {
          "name": "landing-page",
          "path": "../landing-page",
          "integration_branch": "develop",
          "branch_template": "feature/{topic}",
          "integration_strategy": "ff",
          "commit_subject_template": "{type}({scope}): {title}",
          "merge_message_template": "Merge branch '{branch}' into {target}",
          "setup": {
            "install": true,
            "build": false
          }
        }
      ]
    }
  }
}
```

`install: true` runs `npm ci` for each tracked `package-lock.json`. The project settings are kept on `main`, so commit the change on a branch cut from `main` and merge it into `main` yourself. exec reads the settings on the integration branch, so merge `main` into the integration branch (`project/prj-0001/develop`) before running exec.

Matching commands for manual checks and workspace generation:

```bash
# Check the project ID and the schedule and execution paths (check repos in the settings file)
npx specdojo project list

# Generate the VS Code multi-root workspace
npx specdojo config scaffold --workspace --project prj-0001
```

</details>

## 3. Using the register by use case

The register is where you record and track problems, decisions, and work as individual items.
Using `../landing-page`, this section walks through three use cases beginners often meet: a feature (todo), a bug (issue), and a choice of approach (decision).

> [!NOTE]
> The FAQ section, menu bug, and contact form examples are samples for this guide, not facts about a real project.

### 3.1. Filing a feature (todo)

#### Prerequisites

- You want to add a frequently asked questions (FAQ) section at the bottom of the landing page to answer common user questions.
- You want to set a goal and done criteria and track the work.

#### Conversation

```chat
You: I want to add an FAQ section to the landing page. Please file a todo.

Orchestrator: I'll file a todo for adding the FAQ section. Please confirm the details:
  - Title: "Add a frequently asked questions (FAQ) section"
  - topic (used in the item file name and the work branch name): add-faq-section
  - Priority: is medium (normal) fine?
  - Due date (due_on): do you have a target date? (left blank if undecided)
  - Difficulty (difficulty): I recommend medium, since it follows the existing component structure.
  - Owner (owner): shall I assign a nickname from the member list?

You: Priority medium, owner owner, due 2026-11-30, difficulty medium.

Orchestrator: Understood. I'll file the todo with the following and commit it to the register:
  - Type: todo
  - Title: "Add a frequently asked questions (FAQ) section"
  - topic: add-faq-section
  - Priority: medium, owner: owner, due: 2026-11-30, difficulty: medium
  - Input: the FAQ questions and publishing policy are not decided yet; confirm with the user before implementing
  May I file it?

You: Yes, go ahead.

Orchestrator: Created item PJR-FA01 (example) and committed it to the register.
  Please review the item file docs/ja/projects/prj-0001/controls/project-register/pjr-fa01-add-faq-section.md.
  Writing the questions to publish, the accordion UI behavior, and the mobile checks in the item's "done criteria" makes the later AI run go smoothly.
```

#### Results and where to check them

- The item file `docs/ja/projects/prj-0001/controls/project-register/pjr-fa01-add-faq-section.md` is created.
- The item is added to `docs/ja/projects/prj-0001/controls/project-register/generated/pjr-index.md` (the register list).
- The item comes with sections for the overview, done criteria, work, and results.

#### Collapsed commands and configuration diffs

<details>
<summary>CLI command and an example of the created item (click to expand)</summary>

Matching CLI command:

```bash
npx specdojo register add \
  --project prj-0001 \
  --type todo \
  --title "Add a frequently asked questions (FAQ) section" \
  --topic add-faq-section \
  --description "Add an FAQ section at the bottom of the landing page with questions and answers, an accordion UI, and a mobile layout." \
  --priority medium \
  --owner owner \
  --due 2026-11-30 \
  --difficulty medium \
  --input "Confirm the FAQ questions and publishing policy with the user before implementing" \
  --commit-type feat \
  --commit-scope add-faq-section \
  --by specdojo-orchestrator \
  --commit
```

Frontmatter of the created item:

```yaml
---
specdojo:
  id: prj-0001:pjr-fa01-add-faq-section
  type: project
  status: draft
  rulebook: specdojo:pjr-rulebook
  part_of:
    - prj-0001:pjr-index
  item_type: todo
  item_status: open
  priority: medium
  owner: owner
  due_on: "2026-11-30"
---
```

</details>

### 3.2. Investigating and fixing a bug (issue)

#### Prerequisites

- Someone reported that on a smartphone, after opening the navigation menu and tapping a link, the menu overlay does not close.
- You want to record the symptom and reproduction conditions, then investigate and fix it.

#### Conversation

```chat
You: On mobile, after opening the navigation menu, tapping a link doesn't close the menu. I want to file an issue and investigate.

Orchestrator: I'll file an issue for the navigation menu bug. Please confirm:
  - Title: "Investigate and fix the navigation menu not closing on mobile"
  - topic: fix-mobile-nav-close
  - Priority: I recommend high because it affects mobile visitors. What do you think?
  - Owner: is owner fine?
  - Difficulty (difficulty): set medium, since it needs investigation and a fix?
  - Reproduction: do you know the steps or environment to reproduce it?

You: Priority high, owner owner, difficulty medium. It reproduces at a screen width of 768px or less: clicking an anchor link in the menu doesn't trigger the overlay's close handler.

Orchestrator: Understood. I'll file the issue with the following:
  - Type: issue
  - Title: "Investigate and fix the navigation menu not closing on mobile"
  - topic: fix-mobile-nav-close
  - Priority: high, owner: owner, difficulty: medium
  - The reproduction notes go in the item's "Inputs" section
  May I file it?

You: Yes, please file it.

Orchestrator: Created item PJR-NV02 (example).
  It is also listed in the issue log (docs/ja/projects/prj-0001/controls/generated/pm-issue-log.md).
  Once the investigation and fix are clear, record them in the item's "Impact", "Response", and "Results" sections.
```

#### Results and where to check them

- The item file `docs/ja/projects/prj-0001/controls/project-register/pjr-nv02-fix-mobile-nav-close.md` is created.
- It is listed in `docs/ja/projects/prj-0001/controls/generated/pm-issue-log.md` (the issue log).

#### Collapsed commands and configuration diffs

<details>
<summary>CLI command and an example of the issue log (click to expand)</summary>

Matching CLI command:

```bash
npx specdojo register add \
  --project prj-0001 \
  --type issue \
  --title "Investigate and fix the navigation menu not closing on mobile" \
  --topic fix-mobile-nav-close \
  --description "At a screen width of 768px or less, choosing a link in the menu does not close the navigation overlay. Investigate and fix it." \
  --input "Reproduction: at a screen width of 768px or less, open the menu and choose an anchor link" \
  --priority high \
  --owner owner \
  --difficulty medium \
  --by specdojo-orchestrator \
  --commit
```

Example of the generated issue log:

```markdown
| ID       | Status | Title                                                         | Priority | Owner |
| -------- | ------ | ------------------------------------------------------------- | -------- | ----- |
| PJR-NV02 | open   | Investigate and fix the navigation menu not closing on mobile | high     | owner |
```

</details>

### 3.3. Comparing approaches and deciding (decision)

#### Prerequisites

- To add a contact form to the landing page, there are several options (an external form service, your own serverless function, a mailto link, and so on), and you want to compare the trade-offs and decide.

#### Conversation

```chat
You: I want to compare a few ways to implement the contact form and decide. Please file a decision so we can discuss it.

Orchestrator: I'll file a decision on how to implement the contact form. Points to confirm:
  - Title: "Compare and decide how to implement the contact form"
  - topic: contact-form-strategy
  - Owner: shall I assign a nickname from the member list?
  - May I lay out these candidate options in the item?
    - Option A: embed an external form service (Formspree, Google Forms, and so on)
    - Option B: implement our own submission with a serverless function (API endpoint)
    - Option C: only show a mailto link or a contact email address

You: Owner owner, and compare those three options.

Orchestrator: I'll file the decision with the following:
  - Type: decision
  - Title: "Compare and decide how to implement the contact form"
  - topic: contact-form-strategy
  - Owner: owner
  May I file it?

You: Please do.

Orchestrator: Created item PJR-CF03 (example). I laid out the pros and cons of each option in the item:
  - Option A: quick to set up and no server to maintain; the trade-off is the external service's terms and limits.
  - Option B: full control over design and behavior, but needs spam protection and backend maintenance.
  - Option C: no implementation effort, but users must open a mail client, and the published address attracts spam.
  Which approach do you want for the first release? Please tell me along with your reason. (The orchestrator never chooses an option on its own.)

You: I want to start quickly and safely with little maintenance, so we'll adopt option A (external form service).

Orchestrator: Understood. May I update the item as follows and mark the decision as decided?
  - Decision: "Option A: adopt an embedded external form service"
  - Reason: "Reduces maintenance effort while handling spam protection"

You: Yes, please close it.

Orchestrator: Closed decision PJR-CF03 as decided.
  It is recorded in the decision log (docs/ja/projects/prj-0001/controls/generated/pm-decision-log.md).
```

#### Results and where to check them

- The item file `docs/ja/projects/prj-0001/controls/project-register/pjr-cf03-contact-form-strategy.md` records the options, the decision, and the reason, and its status becomes `decided`.
- It appears in `docs/ja/projects/prj-0001/controls/generated/pm-decision-log.md` (the decision log).

#### Collapsed commands and configuration diffs

<details>
<summary>CLI commands and an example of the decision log (click to expand)</summary>

CLI commands to file and close:

```bash
# File the decision
npx specdojo register add \
  --project prj-0001 \
  --type decision \
  --title "Compare and decide how to implement the contact form" \
  --topic contact-form-strategy \
  --description "Compare contact form approaches and record the options, trade-offs, and the reason for the choice." \
  --input "Candidates: external form service, own serverless function, mailto link" \
  --owner owner \
  --by specdojo-orchestrator \
  --commit

# After writing the options, the decision, and the reason in the item, commit it first
# (if the item has uncommitted changes, the next register close --commit stops without recording)
git add docs/ja/projects/prj-0001/controls/project-register/pjr-cf03-contact-form-strategy.md
git commit -m "docs: record contact form decision"

# Close after editing the item (transition to decided)
npx specdojo register close \
  --project prj-0001 \
  --id PJR-CF03 \
  --status decided \
  --by owner \
  --conclusion "Option A: adopt an embedded external form service (reduces maintenance while handling spam)" \
  --commit
```

</details>

### 3.4. Other item types and the operation guide

Besides the types above, the register has the following types. Use them according to your purpose. For how to choose a type and its state transitions, see the [[specdojo:register-operation-guide|Register Operation Guide]].

| Type             | Main use                                                    | Status when finished          |
| ---------------- | ----------------------------------------------------------- | ----------------------------- |
| `todo`           | Work with defined done criteria                             | `done`                        |
| `issue`          | A problem to investigate (symptom, cause, impact) and fix   | `done`                        |
| `decision`       | A choice made by comparing options and recording the reason | `decided`                     |
| `question`       | An open question or point to confirm                        | `decided`                     |
| `change-request` | A request to change an agreed specification or scope        | `done`                        |
| `risk`           | A potential hazard or uncertainty to prepare for            | `done`                        |
| `note`           | An observation or memo for later reference                  | `done` (leave a `conclusion`) |
| `epic`           | A broad grouping of several pieces of work at track level   | `done` (decided by a person)  |
| `handoff`        | A handoff when switching sessions or LLMs                   | `done` (received)             |

## 4. Advanced: running one task in a worktree

You can delegate registered work to AI agents (executor and reporter).
To protect your local working tree, SpecDojo runs tasks **in isolation** using Git worktrees.

### Prerequisites

- The FAQ todo filed in 3.1 (`PJR-FA01`) has done criteria in its item, and they are committed.
- The agent member list (`.specdojo/agent-members.yaml`) and the agent routing (`.specdojo/exec-defaults.yaml`) exist, and the required agent CLIs and providers are available. `init` creates these two files. If you started with an earlier version and they are missing, create them with `npx specdojo init --exec --provider claude --project prj-0001` (replace the provider with the one you use), check their contents, and commit the files it created. An isolated run creates its working tree from committed content, so provider settings that are not committed do not reach the agent.
- The `develop` branch of the product repository `../landing-page` is ready for work.

### Conversation

Ask the orchestrator to run the filed task in isolation. The orchestrator presents the run mode (worktree), the work branch name, and the integration branch, and runs only after you approve.

```chat
You: I want AI to run the FAQ todo I filed (PJR-FA01). Please do it safely.

Orchestrator: I'll prepare the AI run (exec run) for PJR-FA01. Please review the plan:
  - Isolated run: create a dedicated working environment at ../landing-page-specdojo-worktrees/<the task ID actually assigned>/.
  - Git flow rules: following the configured branch rules, create the work branch feature/add-faq-section in the product repository (../landing-page).
  - Agents: assign the executor and reporter chosen by the configured routing.
  - Integration: integrate with the configured strategy. Before exec starts, I'll confirm the actual integration target and steps.
  May I start the AI run with this plan?

You: Yes, please start.

Orchestrator: The run has started.
  [1/4] Prepared the worktree and created feature/add-faq-section in the product repository.
  [2/4] The executor worked to the approved done criteria and recorded the results of the applicable checks.
  [3/4] The reporter wrote the run results (evidence and result).
  [4/4] Integrated with the configured strategy and recorded the outcome in the run record.
  Item PJR-FA01 is now in review (waiting for a person to review it). Please check:
  1. The commit log (git log -1) and diff in the product repository (../landing-page)
  2. The result file (docs/ja/projects/prj-0001/execution/runs/register/PJR-FA01/.../result.md)
  3. The FAQ display and accordion behavior on a local development server
  If everything looks good, tell me to close it.

You: I checked the product commit and the local display. The FAQ works as expected. Please finish it.

Orchestrator: I've confirmed the done criteria are met. May I close PJR-FA01 as done and commit it to the register?

You: Yes, please close it.

Orchestrator: Closed PJR-FA01 as done. Nice work!
```

### Results and where to check them

- On success, the changes are integrated into the configured integration branch. The commit subject's scope is empty unless specified; to get `feat(add-faq-section): ...`, pass `--commit-scope add-faq-section` when filing.
- If the run stops with a failure or in `waiting`, see "Interruption, correction, and re-execution" in the [[specdojo:exec-operation-guide|exec Operation Guide]] for how to find the cause and resume. For a register item, the steps in "Resuming a register execution" continue from the stage where it stopped.
- `result.md` is written to `docs/ja/projects/prj-0001/execution/runs/register/PJR-FA01/<run ID>/`, with the list of changed files and the check records.
- Item `PJR-FA01` moves from `review` to `done`. `register close` stops when the item's work items table has a row where `_TODO_` remains, or a row that is not `done` and has no reason in the notes column, and shows those rows. Fill them in, commit, and run the command again. A `_TODO_` left in any other section only gives a warning, and the close goes ahead; in that case `status` in the item's frontmatter stays `draft`.

### Collapsed commands and configuration diffs

<details>
<summary>Manual CLI commands for the AI run and checks (click to expand)</summary>

Commands to run it by hand:

```bash
# Commit the done criteria you wrote in the item (an isolated run uses committed content)
git add docs/ja/projects/prj-0001/controls/project-register/pjr-fa01-add-faq-section.md
git commit -m "docs: define done criteria for the FAQ section"

# Run one task in isolation in a worktree
npx specdojo exec run \
  --project prj-0001 \
  --register PJR-FA01 \
  --worktree

# Check the integration commit in the product repository
git -C ../landing-page log -1 --stat --first-parent

# Close the item as done
npx specdojo register close \
  --project prj-0001 \
  --id PJR-FA01 \
  --conclusion "Implemented the FAQ section and checked its display and behavior locally" \
  --commit
```

</details>

## 5. Advanced: from an epic to a schedule

This path goes beyond managing individual todos and issues: you plan the landing page's specifications and design documents (requirements, screen design, operating procedures, and so on) as a whole, and create them step by step along their dependencies. The starting point is an epic. Both the deliverables catalog and the strategy are created as child todos of the epic, through the register flow. If you run `schedule strategy generate` without going through an epic, the scope and `approach_rules` are not decided, and it stops.

The flow is:

1. In 5.1, file an epic with a track and a scope.
2. In 5.2, the child todo `catalog-planning` creates the deliverables catalog.
3. In 5.3, the child todo `strategy-planning` creates the strategy (including `approach_rules`).
4. In 5.4, generate the track with `build --only schedule` and check the Ready tasks.
5. In 5.5, run the Ready tasks with `exec run --auto --track`.

### 5.1. Filing an epic

#### Prerequisites

- `catalog_path` (for example `010-deliverables-catalog`), `schedule_path`, `execution_path`, `roles_path`, and `members_path` are set under `projects.prj-0001` in `.specdojo/specdojo.config.json`.
- `pm-roles.yaml` has the ROLE code `BA`, and `BA` is assigned to `roles` of the person in `pm-members.yaml` (nickname `owner`). A project created with `init` or `config init` starts in this state.
  - If a project created with an earlier version has no `pm-roles.yaml`, add `roles_path` to the settings and run `npx specdojo init --project prj-0001`; only `pm-roles.yaml` is added. The member list is not rewritten, so add the `roles` with the user's approval, and commit before you continue.
- Choose the epic's scope (domain) from the domains that have a catalog template. For a domain without a template, `exec plan` in 5.2 stops with "No catalog template found for domain". This example uses `glossary`.

#### Conversation

```chat
You: I'd like a complete, organized set of specifications and design documents for the landing page. Where do I start?

Orchestrator: First, file an epic for each track. The epic is the source of truth for the overall plan, and holds the scope (domain) and the period. Points to confirm:
  - Track name: is launch, for the launch, fine?
  - Scope (domain): choose from the domains that have a catalog template. Shall we start with just glossary?
  - Planned start date and due date: you can leave them out if undecided.
  If any settings (such as `catalog_path`) are missing, I'll show the diff before adding them.

You: Track launch, domain glossary, and due 2026-12-31. Please also prepare the settings.

Orchestrator: Filed epic PJR-AB12. May I go on and file the catalog creation and the strategy creation as child todos?
```

#### Results and where to check them

- The epic is added to the register with its item file.
- You can check the epic and its child items in `generated/pjr-epic-items.md`, and the epic's scope in the overall plan under `execution/generated/`.

#### Collapsed commands and configuration diffs

<details>
<summary>Commands to file the epic, and the project settings diff (click to expand)</summary>

Example settings keys to add under `projects.prj-0001`. They are resolved relative to `base_path`. `init` has already written `members_path` and `roles_path`.

```json
{
  "catalog_path": "010-deliverables-catalog",
  "schedule_path": "schedule",
  "execution_path": "execution",
  "routines_path": "routines",
  "jobs_path": "jobs"
}
```

```bash
# Check which domains have a template (the template's domain field is the domain name)
npx specdojo kata list --kind template | grep dct-
npx specdojo kata show specdojo:dct-glossary-template | grep '^domain:'

# File an epic with a track and a scope (domain)
npx specdojo register add --type epic --title "Prepare the glossary" --topic launch-glossary \
  --track launch --domain glossary --due 2026-12-31 --commit

# Update and check the overall plan
npx specdojo build --only register
npx specdojo build --only dashboard
```

Replace `PJR-AB12` with the ID of the epic you filed.

</details>

### 5.2. Creating the deliverables catalog

#### Prerequisites

- The epic is filed.
- If you run it with an agent, the agent member list and `.specdojo/exec-defaults.yaml` exist. If they are missing, create them with the `init --exec` shown in the prerequisites of "Advanced: running one task in a worktree", and commit them.

#### Conversation

```chat
You: Please create the catalog for the epic's scope.

Orchestrator: I'll file `catalog-planning` (target domain glossary) as a child todo of epic PJR-AB12, and run it with `exec run --register`. During the run, it builds a deliverable decision plan from the input documents, generates the catalog (dct-glossary.yaml) with `catalog scaffold --plan`, registers it in `dct-index.yaml`, and passes `catalog validate`. May I file it?

You: Yes, please go ahead.

Orchestrator: Ran child todo PJR-AB13. Please review dct-glossary.yaml and the decision plan. If there are no problems, I'll close it.
```

#### Results and where to check them

- `docs/ja/projects/prj-0001/010-deliverables-catalog/dct-glossary.yaml` is created.
- The child todo moves to review, and you `register close` it after checking. When all catalog-planning todos are `done`, the track becomes `catalog_status: primary`.

#### Collapsed commands and configuration diffs

<details>
<summary>Commands for the catalog child todo (click to expand)</summary>

```bash
# File the catalog planning as a child todo of the epic
npx specdojo register add --type todo --title "Create the glossary catalog" \
  --topic glossary-catalog --from PJR-AB12 \
  --approach catalog-planning --target domain:glossary --commit

# Run it with an agent (the item's done criteria are the baseline; if you add to the item, commit it first)
npx specdojo exec run --register PJR-AB13

# Close it after checking
npx specdojo register close --id PJR-AB13 --conclusion "Created and validated the catalog" --commit
```

</details>

### 5.3. Creating the strategy

#### Prerequisites

- The catalog planning child todo is `done`.
- The owner role `BA` is assigned to a person in the member list.

#### Conversation

```chat
You: I want to create a strategy for producing the catalog's deliverables.

Orchestrator: I'll file `strategy-planning` (target track launch) as a child todo. During the run, it declares `scope.catalogs`, `include_kinds`, and `approach_rules` in `sch-strategy-launch.yaml`, decides the main owner, and then runs `schedule strategy generate`. Points to confirm:
  - Creation owner (default-owner): use the ROLE code BA?
  - Gate and milestone owners: also BA?

You: BA for all the owner roles, please.

Orchestrator: I'll file it with "pass --default-owner BA" written in the item's input for the main owner. Without it, the `schedule strategy generate` run by the agent cannot determine the main owner's role and stops.
  Ran child todo PJR-AB14. Please review the contents of sch-strategy-launch.yaml (task IDs, deliverable paths, dependencies, owners).
```

#### Results and where to check them

- `docs/ja/projects/prj-0001/schedule/sch-strategy-launch.yaml` is generated.
- Because `sch-strategy-launch.yaml` already exists with `scope` and `approach_rules` written first, `schedule strategy generate` without `--force` does not write and reports "already exists; use --force to overwrite". Check the diff with `--dry-run`, then write with `--force`.
- If `schedule strategy generate` stops partway for missing `approach_rules`, declare the `local_id` of the missing deliverables in `approach_rules`. If it stops with "cannot determine the owner role of these deliverables", supply the owner with `owner_rules`, or with `--owner <local_id>=<ROLE>` and `--default-owner <ROLE>`.

#### Collapsed commands and configuration diffs

<details>
<summary>Commands for the strategy child todo (click to expand)</summary>

```bash
# File the strategy planning as a child todo of the epic
npx specdojo register add --type todo --title "Create the launch strategy" \
  --topic launch-strategy --from PJR-AB12 --depends-on PJR-AB13 \
  --approach strategy-planning --target track:launch \
  --input "The main owner is the ROLE code BA. Pass --default-owner BA --gate-owner BA --milestone-owner BA to schedule strategy generate" \
  --commit

# Run it with an agent (if you add to the item, commit it first)
npx specdojo exec run --register PJR-AB14

# Close it after checking
npx specdojo register close --id PJR-AB14 --conclusion "Created and validated the strategy" --commit
```

The agent runs the following generation inside the child todo. If you run it again after the agent, `--force` may overwrite the strategy the agent created. Run it yourself only if you wrote `scope` and `approach_rules` without delegating to an agent.

```bash
# Check the diff with --dry-run, then write with --force
npx specdojo schedule strategy generate --project prj-0001 --track launch \
  --default-owner BA --gate-owner BA --milestone-owner BA --dry-run
npx specdojo schedule strategy generate --project prj-0001 --track launch \
  --default-owner BA --gate-owner BA --milestone-owner BA --force
```

</details>

### 5.4. Generating the schedule

#### Prerequisites

- The catalog and the strategy (including `approach_rules`) exist.

#### Conversation

```chat
You: I want to generate the schedule and see which tasks I can start now.

Orchestrator: I've checked the strategy for track launch. May I run `build --only schedule` and `exec refresh`?

You: Yes, please run them.

Orchestrator: Generated the schedule (sch-track-launch.yaml) and ran exec refresh.
  I'll read out the task IDs, deliverable paths, owners, and execution modes of the Ready tasks from the generated output. Don't rely on example IDs or fixed paths; check the actual generated content.
```

#### Results and where to check them

- `docs/ja/projects/prj-0001/schedule/sch-track-launch.yaml`
- `docs/ja/projects/prj-0001/execution/generated/ready.json` (the list of tasks you can start)

#### Collapsed commands and configuration diffs

<details>
<summary>CLI commands to build the schedule (click to expand)</summary>

```bash
# Generate the track
npx specdojo build --only schedule --project prj-0001 --track launch --force

# Update Ready tasks and the critical path
npx specdojo exec refresh --project prj-0001
```

</details>

### 5.5. Running the Ready tasks

#### Prerequisites

- After `exec refresh`, there are actual Ready tasks. Check the task IDs and where their deliverables go in the generated output.
- The agent member list (`.specdojo/agent-members.yaml`) has executor and reporter agents. Without them, `exec run --auto` stops with "No agents found" and does not run. `init` creates the list. Only agents of the providers listed in `auto_select_providers` of `.specdojo/exec-defaults.yaml` are selected automatically. If you started with an earlier version and the list is missing, create it with the `init --exec` shown in the prerequisites of "Advanced: running one task in a worktree", and commit it.
- If you run `init` again later, existing files (such as `.specdojo/specdojo.config.json`) are not rewritten and are reported as "Skipped (already exists)". Only missing lines and start scripts are added to `.gitignore`, `.gitattributes`, and `package.json`. With `--exec`, only the missing entries of the selected providers are also added to the list of agents and `exec-defaults.yaml`. Scaffolds are created for the project and locations already in the settings; if you pass a project that is not in the settings to `--project`, `init` stops without writing anything. Check which files would be written with `npx specdojo init --yes --exec --provider claude --dry-run` first. Check the options with `npx specdojo init --help`.

#### Conversation

```chat
You: I want to work through the Ready tasks. First, let me see what will run.

Orchestrator: With `exec run --auto --track launch --dry-run`, I'll show the task IDs, deliverable paths, owners, and execution modes of the tasks that would be chosen. Please review them.
  - May I run them as they are?

You: Yes, please run them.

Orchestrator: Done. Here are the deliverable files and where `result.md` is. The following tasks move up to Ready with `exec refresh`. To run just one, use `--task <task-id>`.
```

#### Results and where to check them

- The deliverable files and `result.md` under `<execution_path>/runs/schedule/<task-id>/<run-id>/` are recorded.
- The following tasks move up to Ready.

#### Collapsed commands and configuration diffs

Replace `<task-id>` with the actual task ID shown in the Ready list, including the angle brackets. For a task owned by a person, start it with `exec claim`, edit the deliverable, and record completion with `exec complete`. Pass the nickname in `pm-members.yaml` (`owner` in this example) to `--by`. The owner role `BA` is a ROLE code used for the strategy's owner arguments.

<details>
<summary>CLI commands to run tasks (click to expand)</summary>

```bash
# Check which tasks will run
npx specdojo exec run --project prj-0001 --auto --track launch --dry-run

# Run automatically in Ready order
npx specdojo exec run --project prj-0001 --auto --track launch

# To run just one
npx specdojo exec run --project prj-0001 --task <task-id>

# Start and complete a task owned by a person
npx specdojo exec claim --project prj-0001 --task <task-id> --by owner
npx specdojo exec complete --project prj-0001 --task <task-id> --by owner
```

</details>

## 6. Advanced: periodic runs with a routine

Define and automate jobs you want to repeat at fixed intervals, such as a daily sweep of unprocessed todos or periodic checks, as a `routine`.

### Prerequisites

- `routines_path` (for example `routines`) and `jobs_path` are set in `.specdojo/specdojo.config.json`.
- A Job is defined in `jobs_path`, and you have verified the inputs the routine passes, the command it runs, its permissions, and its side effects. If there is none, design, approve, and create the Job before the routine. A minimal example of a Job is in "Collapsed commands and configuration diffs" in this chapter. For how to write a Job, see [[specdojo:job-sequence-guide|Examples of Sequential Jobs]]; for operating routines, see the [[specdojo:routine-operation-guide|routine Operation Guide]].

### Conversation

Ask the orchestrator to register a periodic routine. The orchestrator checks the frequency and target conditions, then creates and validates the definition.

```chat
You: I want a routine that checks open high-priority todos every day and processes them.

Orchestrator: I'll set up a periodic routine. Please confirm these settings:
  - Routine ID: rtn-daily-register-sweep (I'll check it doesn't clash with existing definitions)
  - Frequency (interval): is once a day, 1d, fine?
  - Target: todos whose status is open and priority is high?
  - Limit per run (limit): cap it at 3 items per run for safety?
  - Job to call: I'll choose a Job that exists in `jobs_path` and whose input spec I've checked. If there is none, we'll discuss its definition, permissions, and side effects and prepare it separately; I won't assume it exists.
  I'll check that the Job accepts the frequency and filter conditions, along with its input schema and side effects. The routine definition is saved where `routines_path` resolves. May I create it with these settings?

You: Yes, create it with those settings.

Orchestrator: Created the definition file. May I validate its syntax and do a dry run?

You: Yes, please validate it and do a dry run.

Orchestrator: routine validate passed, and I checked the command it will run with the dry run.
  For ongoing operation, call the run command periodically from cron or CI (such as a GitHub Actions scheduled workflow). Would you like a configuration example?

You: Please show me a cron example.

Orchestrator: Here is a cron example that runs due routines at 9 a.m. every day:
  0 9 * * * cd /path/to/landing-page-specdojo && npx specdojo routine run --project prj-0001 --due
```

### Results and where to check them

- `docs/ja/projects/prj-0001/routines/rtn-daily-register-sweep.yaml` is created (when `routines_path` is the default).
- `npx specdojo routine list` shows the routines, whether each is enabled, and when it last ran.
- Unattended periodic operation through cron or CI becomes possible.

### Collapsed commands and configuration diffs

<details>
<summary>Routine definition file and CLI commands (click to expand)</summary>

The following example follows the schema. First, prepare the Job that the routine calls. If `job-register-sweep` is not in `jobs_path`, place the minimal Job below. This Job actually runs the matching todos with `exec run` and changes deliverables, so check and approve the target conditions and the limit before saving it. To use another Job, replace `job` and `inputs` of the routine with the ID and inputs of that Job.

Contents of `jobs/job-register-sweep.yaml`:

```yaml
id: job-register-sweep
name: Sweep of register items
inputs:
  types:
    type: list
    enum: [todo]
  priorities:
    type: list
    enum: [high, medium, low]
  statuses:
    type: list
    enum: [open]
  limit:
    type: integer
    minimum: 1
task:
  mode: command
  command: |
    {{specdojo}} exec run --project "{{project_id}}" --register-filter \
      --register-types "{{inputs.types}}" \
      --register-priorities "{{inputs.priorities}}" \
      --register-statuses "{{inputs.statuses}}" \
      --register-limit "{{inputs.limit}}" \
      --on-failure continue --if-busy skip
run:
  idempotency_key: "{{job_id}}:{{scheduled_at}}"
```

Validate the Job definition.

```bash
npx specdojo job validate --project prj-0001
```

Contents of `routines/rtn-daily-register-sweep.yaml`:

```yaml
id: rtn-daily-register-sweep
name: Daily sweep of open todos in the register
enabled: true
interval: 1d
action:
  kind: job
  job: job-register-sweep
  inputs:
    types: todo
    priorities: high
    statuses: open
    limit: "3"
```

Matching CLI commands:

```bash
# Validate the routine definition syntax
npx specdojo routine validate --project prj-0001

# List routines
npx specdojo routine list --project prj-0001

# Check the planned command (this does not pick out the target todos)
npx specdojo routine run --project prj-0001 --id rtn-daily-register-sweep --dry-run

# Check which todos are picked out
npx specdojo exec run --project prj-0001 --register-filter \
  --register-types todo --register-priorities high --register-statuses open \
  --register-limit 3 --dry-run

# Run all routines that are due
npx specdojo routine run --project prj-0001 --due
```

</details>
