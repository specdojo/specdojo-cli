---
specdojo:
  id: specdojo:command-reference-setup
  type: reference
  status: draft
  part_of:
    - specdojo:command-reference
  translated_from:
    locale: ja
    source_hash: 83a34a06a418228ec1b5fd3be35f1a2a465de8ee228e2c1bdd9cc9abb5f23a99
    date: "2027-01-02"
---

# CLI Command Reference (Setup and Settings)

This document describes the uses, typical examples, and main options of `init`, `config`, `project`, `doctor`, `kata`, `update`, `notice`, and `devcontainer`.

**Scope**

- The commands `init`, `config`, `project`, `doctor`, `kata`, `update`, `notice`, and `devcontainer`

**What you can look up here**

- The use and execution examples of each command, the main options, and the record of distributed copies and the migration notices that `update` handles

**Where to find details**

- See the [[specdojo:command-reference|CLI Command Reference]] for the common options, the stability categories, and where the other commands are described.
- See the guides listed in “Related guides” for operational decisions and procedures.

## 1. init / config / project

| Command           | Use                                                                                                                                                              | Example                                                              |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `init`            | Asks for the language, the providers, and a nickname, and creates the entry point of the orchestrator                                                            | `specdojo init`                                                      |
| `config init`     | Prepares `specdojo.config.json` and `.gitignore` individually                                                                                                    | `specdojo config init`                                               |
| `config show`     | Displays the effective `repos` and `references`, and the values that come from the local settings                                                                | `specdojo config show --project prj-0001`                            |
| `config set-user` | Writes the nickname of the person who uses this checkout (`user.nickname`) in the local settings                                                                 | `specdojo config set-user --nickname indie`                          |
| `config scaffold` | Places individually the providers, the differences in viewpoints, a VS Code workspace, Git hooks, a GitHub Actions workflow, the coordinator project, and Slidev | `specdojo config scaffold --lefthook`                                |
| `project list`    | Displays the registered projects                                                                                                                                 | `specdojo project list`                                              |
| `project add`     | Adds one project to the existing settings                                                                                                                        | `specdojo project add --project prj-0002 --name "Inventory renewal"` |
| `project prepare` | Prepares the integration branch, working tree, rosters, and register of a project in the settings                                                                | `specdojo project prepare --project prj-0002`                        |
| `doctor`          | Checks the prerequisites for setup according to the pattern of the environment you use                                                                           | `specdojo doctor --tmux`                                             |
| `project move`    | Performs a read-only inspection before moving a project to another repository                                                                                    | `specdojo project move prj-0002 --check`                             |

You can omit `--project` in many commands. When omitted, the target project is selected in the order of `SPECDOJO_PROJECT`, the name of the current branch, `current_project`, and the first of `projects`. For how the branch selects a project, see “Top-level keys” in the [[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]].

### 1.1. init

In an interactive terminal, `init` asks only three questions: the language (`ja` or `en`), the providers of the orchestrator (more than one can be specified), and the nickname of the person. The language is used for both `kata_locale` and `output_locale`, and the later questions and the screen are also in that language. The default language is `ja` when the first non-empty value among `LC_ALL`, `LC_MESSAGES`, and `LANG`, in this order, is Japanese, and `en` otherwise. The language is not asked when you pass `--kata-locale` or when the settings already exist. Each answer is validated, and if it is invalid, only that question is asked again. Select at least one provider. It does not create a project; it creates the shared settings with `projects: {}`, and saves the nickname in `user.nickname` of the local settings, which are not managed by Git. The check against the human member roster is skipped only at this first save. It places the agent definitions, permission settings, skills, agent roster, and `exec-defaults.yaml` for every provider, and creates the launch scripts and work assignments only for the selected providers. Finally, it outputs the launch command and guidance for proceeding with the settings from stage 0 of `orchestrator brief`. It guides you to make the first commit on `main` once, together with the foundation, after the project settings are added.

After launching, you can add only the settings with `project add`, or create the first project, register, and human member roster with `config init --project <id> --name <name> [--nickname <nickname>]`. When the nickname is omitted, the saved `user.nickname` is used. `init --project <id>` (also with `--exec` and `--provider`) adds the project to the empty `projects` and continues in the same way. If it stops partway, remove the cause and run the same command again; it creates the missing files and continues. `config init` without arguments creates the template as before.

`init` with `--yes` or `--project` asks no questions, and creates the project, register, and rosters as before. A non-interactive environment also uses the same default values as before. The combined setup with `--exec`, `--catalog`, `--devcontainer`, `--lefthook`, and so on is kept. Existing files are not overwritten, and the skipped paths are displayed. However, `--exec` adds the missing entries of the selected providers to an existing agent roster and execution settings. `--dry-run` only displays the plan, and does not change files or `package.json`.

When it creates a project and the current branch is `develop`, it writes `"integration_branch": "develop"` in the settings (also before the first commit). On any other branch, or outside a Git repository, it does not write the key, and the default `project/<project-id>/develop` is used. When that branch does not exist yet, the "Next steps" at the end tell you to create it and switch to it with `git switch -c project/<project-id>/develop` after the commit. When the current branch is `main`, they tell you to leave `base_path` of the project out of the first commit, and to commit it after switching. When you pass `--nickname`, the name is also saved in `user.nickname` of the local settings, and the other values are kept. When you do not pass it and the default `owner` is used, the name is not saved.

It also creates the role definitions (`pm-roles.yaml`) in the same location as the human member roster, and writes `roles_path` in the settings. The role definitions list the eight standard roles, and all of them are assigned to the first person. If `pm-roles.yaml` already exists, it is not overwritten, and only the roles in it are assigned.

When it creates a project, it reads the time zone (IANA name) of the environment that runs it and writes it in `run.register_date_timezone` of the settings. `containerEnv.TZ` in the `devcontainer.json` created with `--devcontainer` gets the same value. When it reads UTC, it cannot tell your time zone from the default UTC of a container, so, as when the time zone cannot be read, it writes nothing and the default UTC stays. The screen shows the value used, or why nothing was written, and where to change it. `config init` does the same.

When you run `init` or `config init --project` again with settings that already have a project, the settings are not rewritten, and the missing files are created for the project and layout in the settings (such as `base_path`, `members_path`, `roles_path`, `project_register_path`, and `catalog_path`). The target is decided in the order of `--project`, `SPECDOJO_PROJECT`, the name of the current branch, `current_project`, and the first entry in `projects`.

- If the value of `--project` is not in the settings, the command stops before writing anything, and displays the projects in the settings and how to fix the problem. Add a second or later project with `project add`.
- If `members_path`, `roles_path`, or `project_register_path` is not in the settings, the corresponding roster, role definitions, or register is not created, and the missing key is displayed. If you add `--catalog` and there is no `catalog_path`, the command stops before writing anything.
- If the settings file cannot be read as JSON, or has no `projects`, the command also stops before writing anything.
- If the saved `user.nickname` is not in the human member roster, the command tells you to choose another one with `config set-user --nickname <name>` or to add it to the roster. If the name passed with `--nickname` is not in the human member roster, it is not saved, and the command outputs a warning and continues.

The Antigravity (`agy`) provider has been restored. You can specify `antigravity` in `init`, `config scaffold`, and `devcontainer scaffold`. `orchestrator launch --provider antigravity` and, for non-interactive use, `agent launch --provider antigravity --role <edit|review|report>` generate permissions for each session. See the [[specdojo:orchestrator-operation-guide|Orchestrator Operation Guide]] for the conditions of use and the migration steps. Generating user-level settings (`--global`) is still not supported.

In a non-interactive environment, no questions are asked, and the following main options and default values are used.

| Option                         | Use                                                                                                                                 | Default                                                     |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `--yes`                        | Runs with the default values and the specified options without asking questions                                                     | -                                                           |
| `--project <id>`               | The project ID                                                                                                                      | The project in the settings, or `prj-0001` if there is none |
| `--name <name>`                | The display name of the project                                                                                                     | `My Project`                                                |
| `--kata-locale <ja\|en>`       | The language of kata and of the text the CLI writes (written to `kata_locale` and `output_locale`)                                  | `ja`                                                        |
| `--output-locale <ja\|en>`     | Sets the language of the text the CLI writes apart from kata (written only to `output_locale`)                                      | Same as `--kata-locale`                                     |
| `--no-register`                | Does not create a register                                                                                                          | Creates a register                                          |
| `--nickname <nickname>`        | The nickname written in the human member roster and saved in the local settings                                                     | `owner`                                                     |
| `--display-name <name>`        | The display name written in the human member roster                                                                                 | `Project Owner`                                             |
| `--provider <names>`           | Specifies the providers, separated by commas                                                                                        | `codex`                                                     |
| `--exec`                       | Adds the agent roster and launch settings to a repository that already has settings. A new repository gets them without this option | Created only in a new repository                            |
| `--catalog <size>`             | Creates a `small` / `medium` / `large` / `full` deliverable catalog (not asked in the dialogue; how to choose is described later)   | Not created                                                 |
| `--devcontainer`               | Creates a Dev Container for the selected providers                                                                                  | Not created                                                 |
| `--lefthook`                   | Creates Git hooks that check documents and SpecDojo before a commit and before a push                                               | Not created                                                 |
| `--protect-main`               | Adds to the pre-push Git hook a check that refuses a push to main (Git hooks are needed)                                            | Not added                                                   |
| `--github-actions`             | Creates a GitHub Actions workflow (not asked in the dialogue)                                                                       | Not created                                                 |
| `--slidev`                     | Deprecated. Adds Slidev itself and the formatting and check settings for kata                                                       | Not added                                                   |
| `--no-slidev`                  | Does not add Slidev (same as the default)                                                                                           | -                                                           |
| `--devcontainer-preset <name>` | Selects the preset of the Dev Container (`minimal` / `recommended` / `full`)                                                        | `recommended`                                               |
| `--devcontainer-port <port>`   | Fixes the host port of the docs site in the Dev Container (needs `--devcontainer`)                                                  | Not fixed (decided when the container is created)           |
| `--tmux` / `--no-tmux`         | Keeps the session with tmux (for a Dev Container, also creates the main script on the host)                                         | Used only for Dev Containers with `recommended` and `full`  |
| `--workspace-name <name>`      | The name of the parent directory used inside the Dev Container                                                                      | The name of the parent directory on the host                |
| `--dry-run`                    | Only displays what would be created or changed                                                                                      | Writes                                                      |

See “How to decide the metadata and the size” in the [[specdojo:dct-index-rulebook|Deliverables Catalog Index Rulebook]] for how to choose the size for `--catalog`. For deliverables that cannot be created until their names are decided, the screen shows examples of the commands that add them.

To use SpecDojo in English, answer `en` to the first question of the interactive `init`, or add `--kata-locale en`. The selected language is written in the settings, and the later `config init --project` and `init --project` take it over. When `ja` is selected, `output_locale` is not written, because the default is `ja`. With `--yes` and in a non-interactive environment, the language is not asked, and `ja` is used whatever the language of the terminal is. An existing `output_locale` is not overwritten. The screen, and the comments and titles in the files that `init` creates, are written in this language. The SpecDojo documents that the screen refers to are shown as URLs of the public documentation site.

`--devcontainer-preset none` and `-` are deprecated. This version accepts them as the same configuration as `minimal`, and shows an example of replacing them with `--devcontainer-preset minimal` on standard error. Specify `minimal`.

`--slidev` (also in `config scaffold`) is deprecated and will be removed in a later version. In this version it works as before, and shows on standard error where the replacement steps are. No preset adds Slidev. To use slides, follow “Setting up Slidev yourself” in the [[specdojo:kata-guide|Kata Guide]].

When `init` adds the dependencies of Slidev or the Git hooks to `package.json` and `package-lock.json` exists, it also adds them to the lock with `npm install --package-lock-only --ignore-scripts` (this needs network access, and installs nothing in `node_modules`). This is because `npm ci`, which runs when the Dev Container is created, fails with a lock that does not match. It displays the number of added entries, and does not change the versions and sources of the existing entries. When an existing entry would change, when there is no network access, or when the lock is in the old format (`lockfileVersion` 1), it leaves the lock as it was, displays the reason, and guides you in the final “Next steps” to run `npm install` on the host. `config scaffold` does not update the lock, so run `npm install` after it.

When a Dev Container is created, `--tmux` creates tmux in the Dev Container and the main script used on the always-on host (`.specdojo/host/devcontainer-tmux.sh`); when a Dev Container is not created, it creates a script that creates or enters a local tmux session (`.specdojo/host/local-tmux.sh`). If either script already exists, it is not rewritten, so that your changes are kept. To update it to the content of the installed version, review the difference with `update --files-only` and choose. The final guidance shows only the next steps for the selected pattern.

`.specdojo/agent-members.yaml` and `.specdojo/exec-defaults.yaml` created by `init` contain the agents and launch settings of every provider. The work assignments (`routing`) and the targets of automatic selection (`auto_select_providers`) contain only the selected providers. With `--provider none`, no assignment is created until you add the first provider. In a repository that already has settings, the two files are handled only with `--exec`: when neither exists, they are created in the same form, and existing files receive only what is missing for the selected providers (“Adding a provider to use and parent validations”).

For the validation by the parent runner, only the IDs whose corresponding npm script exists in `package.json` are set in `pipeline.parent_validations`; if there is no such script, this setting is omitted. The adopted IDs and the reasons for omission are displayed at execution. When you add scripts later, apply them with `config scaffold --parent-validations`. Finally, it displays, as the next steps, the launch command of the orchestrator, the first filing, an execution example with `--executor-by` / `--reporter-by` that does not use the orchestrator, and the commit of the created files (if no catalog was created, guidance for adding one later with `catalog scaffold` is also included). `run.worktree_base` is `../<repository name>-worktrees`. To set things up individually, use `config init`, `config scaffold`, `register scaffold`, and so on, described below.

### 1.2. config init

`config init` creates the minimal settings of `prj-0001`, with which you can start with the register alone, and guides you to the following commands in the order of checking the settings, the optional provider settings, and creating the register. `run.worktree_base` is set to `../<repository name>-worktrees`, based on the directory name of the repository where it was run. It also appends to `.gitignore` the lines that exclude `node_modules/` of the dependencies, generated files (under `generated/`, `.specdojo/doc-index.json`, and the execution lock of exec), execution logs and metrics (`*.log` and `parent-validation-metrics.jsonl` under `runs/` and `exec/trials/`), and the local settings (`.specdojo/specdojo.local.config.json`). It also adds the lines for secrets and local settings (`.env`, `.env.*`, `!.env.example`, `.claude/settings.local.json`, and `.github/copilot/settings.local.json`). These are placed before the existing lines, so they do not change the effect of your own lines such as `!.env` or `.env*`. Exclusions in `.gitignore` have no effect on files that are already committed. Untracking a file leaves it in the history, so revoke and reissue any secret that you have committed or pushed. It does not change existing lines and adds only the missing ones, so the result does not change no matter how many times it is run. When a line with the same meaning, such as `node_modules`, `/node_modules`, or `**/node_modules`, already exists, `node_modules/` is not appended. Even when the settings file already exists, `.gitignore` is checked. The lines of `.gitattributes` that normalize line endings are added in the same way, only when they are missing. The `*` line is placed before the existing lines, so it does not change the effect of individual rules such as `*.sln text eol=crlf`. It displays the lines that were appended and those that were skipped, and when any were appended, it guides you through the steps for untracking `node_modules/`, generated files, and files such as `.env` that are already tracked. First review the list of what would be untracked with `git ls-files -ci --exclude-standard`; if it has files you manage yourself (such as an API client placed in `generated/`), add a `!<path>` line for them at the end of `.gitignore` so that they are no longer ignored, and then untrack the rest with `git rm -r --cached`. `config init --dry-run` does not write the settings or `.gitignore`, and only displays the planned content. When `specdojo.config.json` cannot be read as JSON, `config init` and `project list` show the path of the file and the reason in one line and end with exit code 1. In `--provider` of `config scaffold`, you can specify `claude`, `codex`, `copilot`, `opencode`, and `antigravity`, and you can also use `--dry-run` and `--force`. With every provider, the authoritative source of the distributed skills (`specdojo-exec-in-session`, `specdojo-exec-recover`, `specdojo-close-check`, `specdojo-onboarding`, `specdojo-joining`, `specdojo-criteria-writing`, and `specdojo-commit-message`) is placed in `.agents/skills/<name>/SKILL.md`. For Claude Code, which does not read `.agents/skills`, a wrapper that makes it read the authoritative source is placed in `.claude/skills/<name>/SKILL.md`. Files that already exist are not overwritten without `--force`. The files are generated inside the repository, and generating the user's own settings (user-level) is not supported.

If there are no markdownlint settings, the normal `init` and `config init` create `.markdownlint.yaml` at the repository root. To match the SpecDojo document conventions, it disables MD013 (line length), MD024 (duplicate headings), MD033 (HTML), MD036 (lines with only emphasis), MD041 (H1 at the beginning), and MD060 (table column widths). For everything else, the default rules of markdownlint are used. `--dry-run` does not write the settings. `init --lefthook` / `--slidev` use the placement of `.markdownlintrc` and the CLI2 settings described later. For the case where settings already exist, and the case where you run `config scaffold --lefthook` / `--slidev` later, see “How existing markdownlint settings are handled” in “config scaffold”.

In an existing repository, check with `specdojo config init --dry-run` and then run `specdojo config init` again; the missing markdownlint settings can be added even when the SpecDojo settings file already exists. To change existing rules, edit them on your side. In particular, when MD013 is enabled, set `MD013: false` to allow long lines. The check of the exec result before a commit gives priority to the settings of the adopting repository that markdownlint-cli reads (including `.markdownlintrc` in parent directories), and if there are none, disables only the above 6 rules with command arguments. No fallback file is created in the adopting repository. Settings exclusive to CLI2 are not read in this check.

When `package.json` exists, a launch script of the orchestrator for each provider is also added. They are `orch:opus`, `orch:sonnet`, `orch:opus:attach`, and `orch:sonnet:attach` for Claude Code, `orch:sol` (`gpt-6.1-sol`) and `orch:luna` (`gpt-6-luna`) for Codex, `orch:agy` and `orch:agy-neon` for Antigravity, `orch:opencode` for OpenCode, and `orch:copilot` for GitHub Copilot. The `:attach` scripts start with `orchestrator attach` (experimental; it notifies you of changes in the register during the dialogue) instead of `launch`, passing the same settings. Existing scripts are not overwritten even with `--force`; running the command again adds only the missing ones.

### 1.3. config show

`config show` displays the paths of `specdojo.config.json` and the local settings `.specdojo/specdojo.local.config.json`, the items overridden locally, and `repos` for each project. Each repository is marked with one of `shared` (shared settings), `local; shared: <path>` (a replaced path), and `local; added` (added locally). For `references`, it displays the alias, the configured path, the resolved real path, `read-only`, and where the setting comes from. Even when the project is narrowed with `--project <id>`, the references common to all projects are displayed. When the local settings have `user.nickname`, `local-user: nickname = <nickname>` is displayed. See “Local settings” in the [[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]] for the permitted keys of the local settings and the order of priority.

### 1.4. config set-user

`config set-user --nickname <name>` writes `user.nickname` in `.specdojo/specdojo.local.config.json` of the main working tree. It creates the file if it does not exist, and keeps the other keys. The name must be a nickname or alias in the human member roster (`members_path`) of one of the projects in the settings; a name that does not match, including a nickname in the agent member registry (`agent-members.yaml`), is not written, and the command ends with exit code 1 (the error text shows only the nicknames of people). The roster is looked up from the shared settings, which are read without validation, so you can rewrite the name even when a wrong name remains in the local settings. When the main working tree has no human member roster (for example, when it stays on `main`), the roster of the working tree where the command is run is used. `--dry-run` displays the target file without writing. At startup, the orchestrator uses `orchestrator brief` to see whether this value exists; if it does not, the orchestrator asks which person in the roster is using it, and saves the answer with this command.

### 1.5. config scaffold

#### 1.5.1. Adding a provider to use and parent validations

`config scaffold --provider <name>` adds the missing files among the agent definitions, permission settings, and skills, and the launch scripts of the orchestrator. When both `agent-members.yaml` and `exec-defaults.yaml` exist, it then adds the provider to the work assignments. The roster and assignments you have edited and their comments are kept, and running the same command again does not change the result. For the list of what is added, see “Adding a provider to use” in the [[specdojo:exec-config-guide|exec Configuration Guide]].

```bash
specdojo config scaffold --provider codex --dry-run
specdojo config scaffold --provider codex
```

| Option                 | Content                                                                                                                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--files-only`         | Used with `--provider`. Places only the distributed files, and does not change the assignments and launch scripts                                                                                       |
| `--parent-validations` | Adds to `pipeline.parent_validations` the validations that have a script in `package.json` and are not listed yet. Existing entries are not changed. It can be used alone or together with `--provider` |

When either of the two files is missing, it only places files and creates no assignment. Create the two files with `init --exec --provider <name>`.

#### 1.5.2. Adding Git hooks, GitHub Actions, and others

`config scaffold --slidev` (deprecated) displays the missing devDependencies among `@slidev/cli`, `prettier-plugin-slidev`, and `prettier`, and then adds them to `package.json`; if they have not been created yet, it creates `.prettierrc`, `.markdownlintignore`, `.markdownlintrc` with the basic settings, and `.markdownlint-cli2.yaml` for VS Code. Items with the same names in the existing dependencies / devDependencies are kept, and when there is no `package.json`, only an example of the additions is displayed. The user installs the dependencies with `npm install`. The content of the settings it creates is the same as in “Setting up Slidev yourself” in the [[specdojo:kata-guide|Kata Guide]].

An existing `.prettierrc` (including those with other extensions, `prettier.config.*`, and the `prettier` settings in `package.json`) is kept even with `--force`, and an example of the settings to merge by hand is displayed. The markdownlint settings and ignore file follow “How existing markdownlint settings are handled” below. When `--lefthook --slidev` are specified together, the new ignore file includes the exclusions of both agent definitions and slides. `--dry-run` only displays the content and does not write. Unless specified, the dependencies and settings of Slidev are not added.

`config scaffold --lefthook` (and likewise `init --lefthook`) generates in the adopting repository `lefthook.yml`, `.markdownlintrc`, `.markdownlint-cli2.yaml`, `.markdownlintignore`, and `tools/install-lefthook.mjs`, `tools/specdojo-pre-commit.mjs`, `tools/specdojo-pre-push.mjs`, and `tools/specdojo-evidence-scan.mjs`, which can be started without dependencies. In pre-commit, only staged Markdown and YAML are formatted with Prettier, and only staged Markdown is checked with markdownlint. If `@specdojo/docs-lint` is available, the custom rules of `specdojo-docs-lint markdownlint`, such as the one for tags that stop the build of the documentation site (MD063), are also added. In addition, `specdojo register build` is run for a project that has staged changes under `project_register_path` in `.specdojo/specdojo.config.json`, and `specdojo catalog validate` for a project that has changes under `catalog_path`. However, for a commit to a dedicated branch of the register (`branches` of `sync`, including the default names), the CLI has finished the checks before the commit, so these two are skipped and one line of guidance is output. They are not skipped with a detached HEAD. When `.specdojo/specdojo.config.json` cannot be read as JSON, these two and `register-branch-guard` described below stop the commit, showing the file to fix and the reason in one line. In a setup without `catalog_path`, the catalog command is not generated, and tests are not included in the hooks.

In pre-commit, the following two are also run.

- `evidence-secret-scan`: Looks for credentials (such as private keys, tokens, and credentials in URLs) in the staged execution records under `base_path` and `execution_path` (default `execution`) of each project, and stops the commit if any are found. The output is only the file, line, and kind; the value is not output. When the SpecDojo settings cannot be read, nothing is done.
- `register-branch-guard`: In a project that uses `sync`, stops a commit that directly changes tickets and execution events outside the dedicated branches (`specdojo register branch-guard --staged`). On a dedicated branch, it lets the commit through. In a project that does not use `sync`, nothing is done.

In pre-push, `tools/specdojo-pre-push.mjs` reads the push targets that Git passes, and runs the following. A push that deletes is not checked.

- For each project, the layout of the execution records in each commit to push (`specdojo exec validate --records-only --commit <commit>`). It does not fail because of an uncommitted run that exists only in the working tree.
- In a project that uses `sync`, only for a push to its dedicated branches, files outside the scope and the form of the tickets (`specdojo register branch-check`).
- Only when it was generated with `--protect-main`, it refuses a push to `refs/heads/main`. This is not included by default. To add it later, recreate the files with `config scaffold --lefthook --protect-main --force`, or add `--protect-main` to `run` of `specdojo-checks` in `lefthook.yml`.

The entry points of the hooks work with the Node standard library alone. If the current working tree has no `node_modules`, the tools in the main working tree are used, and when the specdojo CLI is not found, one line of guidance is output and the check is skipped. pre-push also skips its checks in the same way when the settings cannot be read.

```bash
specdojo config scaffold --lefthook --dry-run
specdojo config scaffold --lefthook
npm install
```

`config scaffold --github-actions` generates, only for users who choose it, `.github/workflows/specdojo-checks.yml` and `tools/specdojo-evidence-scan.mjs`, which the workflow uses. `init --github-actions` creates the same files. The workflow has the following two jobs.

- `evidence-secret-scan`: Checks the tracked execution records with `node tools/specdojo-evidence-scan.mjs --tracked`. It does not install dependencies.
- `run-record-layout`: After `npm ci`, runs `npx --no-install specdojo exec validate --project <id> --records-only` for each project. `package-lock.json` and `specdojo` in devDependencies are needed.

It runs on a push to any branch, on a pull request, and when started by hand. It does not run on a push to a dedicated branch of the register (`project/*/sync/**`, `project/*/register`, and branches renamed in the settings); that content is checked in the push after it is merged into the integration branch and in the pull request. An existing workflow and scripts are not overwritten without `--force`. `--dry-run` only displays the plan without writing.

```bash
specdojo config scaffold --github-actions --dry-run
specdojo config scaffold --github-actions
```

The generated markdownlint settings adjust rules such as line length for SpecDojo documents, and the ignore file excludes the agent definitions of Claude Code, GitHub Copilot, and OpenCode from the checks. An existing `lefthook.yml` and existing files in `tools/` are not overwritten without `--force`. If you keep a `lefthook.yml` generated by an earlier version, pre-push and the added checks are not included. Recreate it with `--force`, and then restore the parts you had corrected by hand. For the necessary devDependencies `lefthook`, `prettier`, and `markdownlint-cli` and the npm scripts `prepare` and `pre-commit`, the missing items are displayed before `package.json` is changed, and are then added. Scripts, dependencies, and devDependencies with the same names are kept even when `--force` is specified. When there is no `package.json`, the necessary JSON is only displayed, and no file is newly created. The installer skips a linked worktree and an environment without `node_modules/lefthook`, treating them as success. Run `npm install` in the primary worktree, or run `node tools/install-lefthook.mjs` if you kept an existing `prepare`. The entry point that calls Git from within a hook removes repository-local environment variables such as `GIT_DIR` before examining the staged files.

The generated settings correspond to the tools as follows. CLI2 itself is not added to the development dependencies.

| Settings                  | Tool that reads it, and its role                                                                                                                                 |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.markdownlintrc`         | The basic settings read by markdownlint-cli (the commit hook and the result check of exec run). JSON that begins with `{` and specifies `MD013: false` and so on |
| `.markdownlint-cli2.yaml` | For the markdownlint extension of VS Code and markdownlint-cli2. Reads `.markdownlintrc` with `config.extends`, and adjusts per file with `overrides`            |
| `.markdownlintignore`     | For markdownlint-cli. Excludes agent definitions, Slidev kata, and so on from the hook and result checks. CLI2 and the VS Code extension do not read it          |

**How existing markdownlint settings are handled**

If `.markdownlint.*`, `.markdownlintrc`, or `.markdownlint-cli2.*` already exists, `init` and `config init` keep it and do not add `.markdownlint.yaml`. `--lefthook` and `--slidev` handle existing settings as follows.

- Existing settings and `.markdownlintignore` are kept without being overwritten even with `--force`, and an example of the settings to merge by hand is displayed. The lines to add to `.markdownlintignore` are displayed only when `--slidev` is specified.
- When there is a conflict with the existing settings, missing settings files are not created automatically either, and the missing settings are displayed. When `.markdownlint.*` is kept, how to migrate is also displayed. The migration steps below are not performed automatically even with `--force`.
- As an exception, when the only markdownlint settings are a `.markdownlint.yaml` that is unchanged since `init` or `config init` created it, `.markdownlintrc` with the same rules and `.markdownlint-cli2.yaml` are created, and the original file is removed and reported. A file whose comments or rules were changed, and one that exists alongside other markdownlint settings, are kept.

If `.markdownlint.jsonc` and so on generated by an earlier scaffold remain, `overrides` of CLI2 does not take effect in VS Code. Migrate an existing repository by the following steps.

1. Move the existing rules in `.markdownlint.jsonc` / `.json` / `.yaml` / `.yml` to `.markdownlintrc`.
   Convert YAML to JSON, remove the comments, and make the file begin with `{`.
   If there is an existing `.markdownlintrc`, merge the rules.
2. Remove the old `.markdownlint.*` that you moved. Also check for settings in the parent directories of the target files.
3. Set `config.extends: .markdownlintrc` in the existing `.markdownlint-cli2.*` if there is one, or in `.markdownlint-cli2.yaml` if not. Make the relative path match the location of the CLI2 settings file.
   If you use Slidev, merge its override at the beginning.
4. Place the Slidev override of Prettier at the end, and use the same globs in `.markdownlintignore` and in `filter` of CLI2.
   Open slides and normal documents in VS Code, and confirm that the basic settings also take effect in the hook and result checks.

For the exception that is replaced automatically, see “How existing markdownlint settings are handled” above. See “Verifying Slidev kata” in the [[specdojo:kata-guide|Kata Guide]] for the steps for verifying the build and display of Slidev.

`config scaffold --workspace` generates a VS Code multi-root workspace (`<project-id>.code-workspace`) in the repository root from the `repos` declaration in `.specdojo/specdojo.config.json`. `folders` lists the project repository (`.`) and each product repository (`repos[].path`) in the order of declaration, so that even in a separate-repository setup you can open the project and the products at the same time in one VS Code window. You can specify the target project with `--project <id>`; when omitted, `SPECDOJO_PROJECT`, the name of the current branch, `current_project`, and the first of `projects` are used in this order. An existing file is not overwritten unless `--force` is specified. It is an error for a project that does not declare `repos`. `--dry-run` only displays the planned content without writing.

```bash
specdojo config scaffold --workspace
specdojo config scaffold --workspace --project prj-0002 --dry-run
specdojo config scaffold --workspace --force
```

`config scaffold --coordinator` makes one of the projects in the settings the coordinator project, which looks at several projects together. It is not needed when you do not use a coordinator. See “Placing the coordinator project” in the [[specdojo:coordinator-orchestrator-guide|Coordinator Orchestrator Design Guide]] for the whole procedure.

```bash
specdojo config scaffold --coordinator --project prj-0000 \
  --manages prj-0001 --manages prj-0002 --provider claude --dry-run
specdojo config scaffold --coordinator --project prj-0000 \
  --manages prj-0001 --manages prj-0002 --provider claude
```

| Option            | Role                                                                                                                                                                                     |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--project <id>`  | The project to make the coordinator. It can be omitted only when the settings have exactly one coordinator. It is not selected from the current branch or `current_project`              |
| `--manages <id>`  | A project to manage. It can be specified repeatedly, and is added to the current declaration. Pass a project in another repository by its alias in `external_projects`                   |
| `--provider <id>` | The provider that starts the coordinator (`claude` or `codex`). To start it with both, run the command twice, once for each                                                              |
| `--dry-run`       | Shows the files to write, the script in `package.json`, and the difference in the settings, and writes nothing                                                                           |
| `--force`         | Overwrites the skill, agent definition, and permission settings already placed with the content recreated from the originals. The playbook and an npm script with the same name are kept |

It writes the following. The ID and `base_path` of the coordinator project are already filled in.

| What               | `claude`                                                                                                      | `codex`                                                                            |
| ------------------ | ------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Declarations       | `coordinator.manages` of the coordinator, and `coordinated_by` of each managed project in the same repository | Same as on the left                                                                |
| Skill              | `.agents/skills/coordinator-orchestrator/`, and the skill of the same name in `.claude/skills/` that reads it | `.agents/skills/coordinator-orchestrator/`                                         |
| Entry instructions | `.claude/agents/coordinator-orchestrator.md`                                                                  | `.specdojo/codex/coordinator.md`                                                   |
| Permissions        | `.specdojo/claude/settings.coordinator.json`                                                                  | `<base_path>/.codex/rules/coordinator.rules`, and the sandbox specified at startup |
| Playbook           | `playbook_path` of the coordinator (default `<base_path>/030-project-management/pm-orchestrator-playbook.md`) | Same as on the left                                                                |
| Start              | The npm script `orch:coordinator:claude`                                                                      | The npm script `orch:coordinator:codex`                                            |

With either provider, when the package of the documentation site (`@specdojo/docs-site`) is installed, it also adds the npm script `docs:dev` (`specdojo-docs-site dev .`), which shows the documents of the managed projects together. When the package is not installed, the script is not added, and how to install the package is shown. An existing `docs:dev` is not changed, even with `--force`.

In the following cases, it shows the reason, writes nothing, and stops with exit code 1.

- The provider is neither `claude` nor `codex`. There is no template of the settings that narrow the permissions of the coordinator.
- Another project is already the coordinator. Only one coordinator can be placed in a repository.
- A project to manage points to another coordinator with `coordinated_by`.
- A project in another repository does not point to this coordinator with `coordinated_by`. The settings of the other repository are not rewritten, so the JSON to add there is shown.
- `base_path` of the coordinator points to the top level or the outside of the repository, or contains anything other than letters, digits, spaces, `.`, `_`, `-`, and `/`.

When a project in the same repository points to this coordinator with `coordinated_by` but is not in `manages`, it is added to `manages` so that both declarations match.

### 1.6. doctor

`doctor` shows the state of the installation and the settings, one line per item. The mark at the head of a line is `[ok]` for no problem, `[NG]` for a missing requirement, `[!!]` for a warning, and `[--]` for information about the environment. If there is even one `[NG]`, it ends with exit code 1; otherwise it ends with 0. Warnings do not change the exit code. When something required is missing, it displays how to install it on your OS (for Linux, the example is for Debian and Ubuntu) or how to fix it, and gives the URL of the [[specdojo:environment-setup-guide|Environment Setup Guide]] on the last line.

| Item                                                   | When it is checked                                                                                                                                                 | Result when there is a problem                                          |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| Node.js (the version in `engines`)                     | Always                                                                                                                                                             | Missing requirement                                                     |
| Git and its `user.name` and `user.email`               | Always                                                                                                                                                             | Missing requirement                                                     |
| Agent CLIs (claude, codex, opencode, copilot, and agy) | Always                                                                                                                                                             | Missing requirement or warning (see the rules for the agent CLIs below) |
| `config`                                               | Shown only when `.specdojo/specdojo.config.json` cannot be loaded or fails its checks                                                                              | Missing requirement                                                     |
| `agent settings`                                       | Shown only when settings remain where they are no longer read (`.specdojo/exec-agent.yaml`, or `rate_limit_policy` in an exec strategy)                            | Missing requirement (shows where to move them)                          |
| `git for repos`                                        | Shown only when a project declares `repos` and Git is older than 2.38                                                                                              | Missing requirement (shows the required and current versions)           |
| `worktree base`                                        | Shown only when `worktree_base` of a project cannot be written (for example, made as root when a Dev Container was created)                                        | Warning (shows the command that fixes it)                               |
| `.env`                                                 | Shown only when `.env` in the repository root has names that start with `SPECDOJO_` or names of API keys of the agent CLIs                                         | Warning (shows only the names)                                          |
| `.gitattributes`                                       | Shown only when `.specdojo/specdojo.config.json` exists and `.gitattributes` lacks lines that `config init` requires (or does not exist)                           | Warning (shows that `config init` adds them)                            |
| `orch scripts`                                         | Shown only when an `orch:*` script in `package.json` with the same name as a template contains `$(cat …)`, or lacks the `--settings` that the current template has | Warning (shows the lines of the current template to replace it with)    |
| `Git Bash`                                             | Windows. Looks for `bash.exe` of Git for Windows, which runs the agent commands                                                                                    | Missing requirement                                                     |
| Docker                                                 | `--devcontainer` (skipped inside a Dev Container)                                                                                                                  | Missing requirement                                                     |
| Dev Container CLI                                      | `--devcontainer` (skipped inside a Dev Container)                                                                                                                  | Warning. Missing requirement when `--tmux` is also given                |
| tmux                                                   | `--tmux` (skipped when `--devcontainer` is also given inside a Dev Container)                                                                                      | Missing requirement                                                     |
| `WSL path`                                             | Shown only when the working tree is under `/mnt/` in WSL                                                                                                           | Warning                                                                 |
| `node-pty`                                             | Always                                                                                                                                                             | Warning (`orchestrator attach` cannot notify of changes)                |
| `D2 CLI`                                               | Shown only when `@specdojo/docs-site` is in `node_modules` of the repository and the D2 CLI is missing or its version differs                                      | Warning (shows how to install it)                                       |
| `notice <project-id>`                                  | Shown only when a migration notice applies                                                                                                                         | Warning                                                                 |
| `distributed files`                                    | Shown only when distributed files differ from the originals of the installed version, or newly distributed files are missing                                       | Warning                                                                 |
| `inbox <project-id>`                                   | Shown only when the register inbox has untriaged items                                                                                                             | Warning                                                                 |

For the order in which `Git Bash` is searched for, see “Startup on Windows” in the [[specdojo:exec-config-guide|exec Configuration Guide]].

The agent CLIs are judged as follows. The CLIs it requires are those that the scripts in `package.json` use with `orchestrator launch --provider <name>`. `init` places the settings files of every provider but creates scripts only for the selected ones, so there is no warning when the CLI of a provider you did not select is not installed.

- If there is no such script, any one agent CLI is enough. If none is installed, it is a missing requirement.
- If none of the CLIs used is installed, it is a missing requirement; if only some are missing, it is a warning.
- When `--devcontainer` is run on the host, it is only a warning as long as another agent CLI is installed, because the CLI runs inside the container.

The warning lines show the following.

- `.env`: the names of `SPECDOJO_` settings and of API keys and tokens (such as `ANTHROPIC_API_KEY` and `OPENAI_API_KEY`) that remain in `.env`, which SpecDojo does not load. Move those you need to the environment that starts `specdojo`. The values are not shown.
- `notice <project-id>`: the migration notices that apply to each project in the settings (“Migration notices (notice)” in this document).
- `distributed files`: the number of distributed files (such as skills, agent definitions, and `lefthook.yml`) that differ from the originals and the number of newly distributed files that are missing, the breakdown by origin (not modified since distribution, modified, newly distributed but not yet present, and of unknown origin; “Record of distributed copies” in this document), and `npx specdojo update --files-only` (and also `--apply-unmodified` if there are copies that have not been modified or newly distributed files). Among the files that do not exist, those the user removed and those recorded as left absent are not counted. Those whose original or local file changed after the decision to keep the difference are reported with the reason and how to revisit the decision (“Differences kept on purpose” in this document).
- `inbox <project-id>`: the number of untriaged items in the register inbox of each project (judged in the same way as `generated/pjr-inbox.md`) and how to read them. A project with 0 items is not output.

### 1.7. project move

`project move <project-id> --check` lists what must be cleaned up before moving a project to another repository, and what is copied or rewritten when moving it. It does not rewrite files, Git refs, or the register. The move itself is not automated yet, so `--check` is required. Without it, it is an error. With `--json`, the same results are output as JSON.

| Inspection             | What is examined                                                                                                                                                                                                            |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `register-items`       | Register items whose status is `in-progress` or `waiting`                                                                                                                                                                   |
| `schedule-tasks`       | schedule tasks whose state is `doing` or `blocked`                                                                                                                                                                          |
| `exec-worktrees`       | The exec branches of the project repository (`exec/<project-id>-*`); for each of `repos`, the work branches the runner recorded and the branches that match `exec/<project-id>-*` or `branch_template`; and their worktrees |
| `integration-branches` | Whether `integration_branch` of the project and of `repos` exists                                                                                                                                                           |
| `routines`             | The enabled routines in `routines_path`                                                                                                                                                                                     |
| `cross-project-links`  | Wikilinks between the project to move and the other projects, and references in the frontmatter with `<project-id>:`                                                                                                        |
| `config`               | The settings to copy (the entry of the project in `specdojo.config.json`, the relative paths of `repos`, the rosters, `exec-defaults`, and the local settings)                                                              |
| `kata`                 | The number of kata referred to, and where the kata come from (`docs/ja/specdojo` of this repository, or the version of `specdojo` in `package.json`)                                                                        |

For each inspection, one of `ok` (no problem), `needs-cleanup` (cleanup is needed before moving), and `check-manually` (check by hand) is output. If there is even one `needs-cleanup`, it ends with exit code 1.

```bash
specdojo project move prj-0002 --check
specdojo project move prj-0002 --check --json
```

### 1.8. project add

`project add` adds one project to `projects` in the existing settings (`.specdojo/specdojo.config.json`). It does not change what is already there. It writes only in the working tree of the current branch, and neither commits nor pushes. For the steps after adding, see “Adding a second or later project” in the [[specdojo:branch-workflow-guide|Branch Workflow Guide]].

```bash
specdojo project add --project prj-0002 --name "Inventory renewal" --dry-run
specdojo project add --project prj-0002 --name "Inventory renewal" \
  --repo app=../app --repo-branch app=develop
```

| Option                        | Use                                                                                                                                                                                                                      |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `--project <id>`              | The ID of the project to add. Required                                                                                                                                                                                   |
| `--name <name>`               | The name of the project. Required. It is written in `name` of the settings, and used in the titles of the documents that `project prepare` creates                                                                       |
| `--repo <name=path>`          | The name of a repository to change, and its relative path from the SpecDojo root. Repeatable                                                                                                                             |
| `--repo-branch <name=branch>` | The integration branch of that repository. Usable only for a name passed with `--repo`. Repeatable. For a repository without it, the command tells you that each run integrates into the branch checked out at that time |
| `--sync [remote]`             | Synchronize register entries to a remote. Writes `sync.enabled: true`, and also `sync.remote` when you pass a remote other than `origin`                                                                                 |
| `--no-sync`                   | Work only locally. Writes `sync.enabled: false`. When you pass neither, `sync` is not written, and `orchestrator brief` guides you to decide before the first filing                                                     |
| `--dry-run`                   | Only shows what would be added and the files that would be written, and writes nothing                                                                                                                                   |

- The locations of the register, the rosters, the deliverables catalog, and so on are the same defaults as `config init --project`. Even when run on `develop`, it does not write `integration_branch`, and the default `project/<project-id>/develop` is used.
- As with `config init`, only the missing lines are added to `.gitignore` and `.gitattributes`.
- In the following cases, it outputs the reason to standard error, writes nothing, and ends with exit code 1.
  - There are no settings, or they cannot be read. The ID is already in the settings, or is the same as an alias in `external_projects`. The form of the ID or the name is invalid.
  - The path of a repository you passed does not exist, or is not the top level of a Git repository. The integration branch you passed does not exist locally in that repository.
- When a project with the same ID exists behind `external_projects` of the same settings, it outputs a warning to standard error, because `Refs: <project-id>:PJR-XXXX` in a commit no longer tells which project it means. The settings are still written, and the exit code stays 0. Overlaps with repositories that are not in `external_projects` are not checked.
- On success, it shows the written files and the next steps (commit, merge into `main`, and `project prepare`) on standard output, and ends with exit code 0.

### 1.9. project prepare

`project prepare` prepares the integration branch, the working tree, the role definitions, the human member roster, and the register of a project in the settings. It skips what already exists, and does not overwrite it. If it stops partway, remove the cause and run the same command again; it creates only what remains. It neither commits nor pushes.

```bash
specdojo project prepare --project prj-0002 --dry-run
specdojo project prepare --project prj-0002
```

| Option                   | Use                                                                                                                                            | Default                                             |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `--project <id>`         | The ID of the project to prepare. Required                                                                                                     | -                                                   |
| `--worktree-path <path>` | The location of the working tree. A relative path is counted from where the command is run                                                     | `<repo>-<project-id>` next to the main working tree |
| `--no-worktree`          | Does not create a working tree                                                                                                                 | Creates one                                         |
| `--start-point <ref>`    | Where a new integration branch starts from                                                                                                     | `main`, or the current commit if there is none      |
| `--nickname <nickname>`  | The nickname of the first person, written in the human member roster. It is also saved in the local settings when they have no `user.nickname` | The saved `user.nickname`                           |
| `--dry-run`              | Only shows the branch, the working tree, and the files that would be created, and creates nothing                                              | Creates them                                        |

- **Integration branch**: If it exists locally, it is used as it is. If only a remote-tracking branch exists, that branch is taken over. If neither exists, the branch is created from `main`. In a repository without `main`, it is created from the current commit, as in stage 1 of `orchestrator brief`.
- **Working tree**: If the integration branch is checked out in some working tree, that one is used. With `--no-worktree`, when the branch is not checked out anywhere, only the branch is created, and the command tells you to switch to it and run the same command again. The exit code is 0 in this case too.
- **Rosters and register**: The locations are decided by the settings in the integration branch. For a key that those settings do not have (such as `members_path`), the file is not created, and the missing key is shown.
- **Synchronization**: Even when `sync` is enabled, it neither pushes nor runs `register branch-push`; they are shown as next steps.

In the following cases, it outputs the reason to standard error, creates nothing, and ends with exit code 1.

- The project is not in the settings. The location is not a Git repository, or there is no commit yet.
- The settings in the starting `main` (or in what `--start-point` points to), or in the existing integration branch, do not have the project. Merge the change of the settings first.
- Something else exists at the location of the working tree. The folder of a registered working tree is missing.
- The human member roster has to be created, but no nickname is decided, or `--nickname` differs from the saved `user.nickname`.

On success, it shows for each part whether it was created or already exists, and the next steps, on standard output, and ends with exit code 0.

### 1.10. kata

`kata` checks and obtains the kata created or overridden in the adopting repository and the kata referred to from the npm package. The target types are rulebook / standard / recipe / sample / template. When a file exists at the same canonical path, the one in the adopting repository takes priority. The kata of `kata_authority` are resolved from `docs/ja/specdojo/<type>s/<kata_authority>/`, and are also displayed in `kata list` and `kata show`. The old `docs/ja/kata/<type>s/` is also read, and guidance for moving to the new location is output to standard error. When the same ID exists in both the new and old locations, the new location takes priority.

For rulebook / standard / recipe / sample / template, the variant in the language selected with `kata_locale` in the settings (`docs/<locale>/specdojo/<type>s/`) is looked for first, and if there is none, the resolution falls back to `ja`. The resolution order is “the selected language in the adopting repository → `ja` in the adopting repository → the selected language in the package → `ja` in the package”, and the order in which ejected kata in the adopting repository take priority over the package does not change. The paths of rulebooks, recipes, samples, and templates shown in exec plans and so on are also resolved in the same order. `kata eject` and `kata install` copy to the location of the resolved language. The last column of `kata list`, `LOCALE`, shows the language of the resolved document, and a document that fell back to Japanese when English was selected is displayed as `ja (fallback)`. The templates of the register tickets, the register list, its derived views, and the index of the deliverable catalog use the language selected with `output_locale`, not `kata_locale`. The language of the templates for plans and results (`exec-templates`) is also selected with `output_locale`, and `kata list` shows the templates in that language.

When you declare the repository of SpecDojo itself (a repository that has the kata directories) in `repos` of a project, its working version is inserted between the adopting repository and the package, and kata not yet published take priority over those bundled with npm. The `SOURCE` column of `kata list` becomes `repo:<name>`, and `kata eject` and `kata install` copy the working version to the adopting repository. An exec plan refers to the working version as `<repo>:<path>`, and a plan for kata maintenance uses that value in `targets`. grade uses the kata in the adopting repository and the working version as evaluation targets and reference material, and does not use the kata bundled with npm. The creation of a maintenance plan that targets kata bundled with npm (`node_modules/specdojo`) is stopped. Only one repository of SpecDojo itself can be declared.

| Command                  | Use                                                                                               | Example                                                   |
| ------------------------ | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `kata list`              | Lists the kata with where they were resolved from and whether they can be ejected                 | `specdojo kata list --all`                                |
| `kata show <id>`         | Displays the content of a kata following the resolution order                                     | `specdojo kata show specdojo:pjr-rulebook`                |
| `kata status`            | Displays whether each kata is referenced / ejected, and the differences from the package original | `specdojo kata status --kind template`                    |
| `kata eject`             | Copies a kata of the package and its supplementary files to the canonical path                    | `specdojo kata eject --id specdojo:pjr-rulebook`          |
| `kata install`           | Copies all types that can be ejected to the adopting repository                                   | `specdojo kata install --all --dry-run`                   |
| `kata confirm <kata...>` | Sets kata that a person has confirmed to `ready`, and records it                                  | `specdojo kata confirm cxd br --by <name> --ref PJR-XXXX` |

Main options:

| Option           | Use                                                                                                                                                                                                                                  |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `--kind <kind>`  | Narrows `list` / `show` / `status` by type                                                                                                                                                                                           |
| `--project <id>` | Specifies the project in whose `repos` the working version of SpecDojo itself is looked for. When omitted, `SPECDOJO_PROJECT`, the name of the current branch, `current_project`, and the first of `projects` are used in this order |
| `--dry-run`      | For `eject` / `install`, only displays what would be copied. For `confirm`, only displays the files to be changed and the reasons to stop                                                                                            |
| `--by <name>`    | Required for `confirm`. The person who decided on the confirmation. Limited to people in the roster (`type: human`)                                                                                                                  |
| `--ref <id>`     | Required for `confirm`. The register item that is the basis of the decision (`PJR-XXXX`)                                                                                                                                             |
| `--force`        | For `eject` / `install --all`, overwrites existing files                                                                                                                                                                             |
| `--all`          | For `list`, also displays `exec-template` / `schema`, which cannot be ejected. For `install`, targets all files of rulebook / standard / recipe / sample / template                                                                  |

`--dry-run` of `list` / `show` / `status` has no effect, so specifying it outputs a deprecation warning. It is planned to be removed in the next version in which compatibility can be changed. Remove it from your calls.

In `status`, `ejected` means that the adopting repository side is being referred to, and `referenced` means that the package side is being referred to. An ejected file is compared with the package original, and `same` / `modified` / `package-missing` is displayed.

By default, `list` displays only the types that can be ejected. `exec-template` and `schema`, whose `EJECTABLE` column is `no`, are displayed when `--all` or a type, as in `--kind exec-template`, is specified. They have no frontmatter, so their IDs come from the file names (`xep-template`, `dct-plan.schema`) and do not have the `specdojo:` prefix. `show` can refer to any type.

`eject` and `install --all` do not overwrite existing files without `--force`, and display them as `skip`. `exec-templates` and `schemas`, which must be used in the same version as the CLI, are out of scope of individual eject; when they are specified, it displays that they are reference-only, and ends with exit code 1. `install --all` is an explicit means of obtaining everything for serving a documentation site or for offline operation, and is not used in the normal setup path.

Supplementary files are not counted as kata in the list, and are copied together with the main file by `eject` and `install --all`. A difference only in the supplementary files is also included in `modified` of the ejected parent kata. See “Supplementary files of kata” in the [[specdojo:kata-guide|Kata Guide]] for the covered formats and details of the naming, location, and dry-run of supplementary files.

`confirm` sets the `status` of kata that a person has decided to confirm to `ready`, and records that decision. It does not judge whether they may be confirmed. When you pass one or more kata names (the names without `-rulebook`), it changes the rulebook, and the recipes, samples, and templates that the rulebook declares in its frontmatter, that are `draft`. When the kata are in the product repository, it changes the working version declared in `repos`. It looks in the authoritative `docs/ja/specdojo/` first, and changes a document that is not there in the location of `kata_locale` in the settings (`docs/en/specdojo/` for `en`). Kata bundled with npm are out of scope. It cannot be used from the environment of an agent run (an environment that has `SPECDOJO_AGENT_ROLE`).

If any of the following applies, it shows the reason and the file with `STOP`, changes none of the kata passed, and ends with exit code 1 (the same applies to `--dry-run`). Approval is given to the set that was passed, so it does not change only part of the set. To confirm only the rest, leave out the kata that stopped it and run it again.

- `_CONTEXT_:` remains at the beginning of a paragraph or list item. In a rulebook, `_UNDECIDED_:` and `_TODO_:` also stop it, as undecided matters of the kata itself. `_UNDECIDED_` and `_TODO_` in recipes, samples, and templates are example content or fields to fill in, so they do not stop it. Markers inside code or in the middle of a sentence are not counted.
- The `status` is neither `draft` nor `ready` (such as deprecated kata).
- A declared file does not exist, the ID in the declaration differs from the ID of the file, or a file that matches the naming rule is not in the declaration.

When the grade is not a pass, the content has changed after the grade, or a declaration is still `undecided`, it outputs `WARN` and continues.

The record of the confirmation is kept in `<execution_path>/kata/confirmations/<UTC>-<random number>.json` of the project, one file per confirmation. It holds the person who confirmed, the time, the basis, the list of files, the hashes of the content before and after the change, and the warnings that were output, so searching this directory by kata name or path shows when and by whom a kata was confirmed. It does not commit. Commit the changed files and the record in their own repositories. The record is written before the kata files. If the command is killed on the way, run it again with the same arguments: it changes the remaining `draft` files and creates one more record. Commit both records. To give up the confirmation, restore the changed files and delete the record.

Errors in the arguments and settings are output to standard error. The same applies to the other `kata` commands.

The `status` of a translation that has a Japanese source is not changed, because translations are checked separately. Only for translations that matched their source until just before the change, `source_hash` in `translated_from` is set to match the changed source. The hashes of outdated translations are not changed.

## 2. update

`specdojo update` passes its arguments as they are to `npx --yes @specdojo/update@latest`. The latest version of that independent tool handles the update steps. Only when `--files-only` is specified, the installed `specdojo` itself checks the distributed copies.

For the first upgrade from 0.18.x or earlier, call the tool directly. `specdojo update` in old versions does not delegate to the tool.

```bash
npx @specdojo/update --dry-run
npx @specdojo/update
# 0.19.0 and later
npx specdojo update --dry-run
npx specdojo update --to 0.19.0 --yes
npx specdojo update --to ../specdojo-0.19.0.tgz
```

| Option passed to the tool | Use                                                                                   |
| ------------------------- | ------------------------------------------------------------------------------------- |
| `--to <spec>`             | The version, dist-tag, or tarball path to upgrade to. The default is `latest`         |
| `--dry-run`               | Only shows the plan, and neither runs commands nor rewrites anything                  |
| `--yes`, `-y`             | Skips the confirmation for running the plan. It stops at a step that a human performs |
| `--done <id>`             | Specifies a step for a human that has been finished. Can be specified repeatedly      |

The tool compares the versions, displays the CHANGELOG, and presents and confirms a plan based on the notices. It then proceeds in the order of the steps before installation (commands of the old version and work that a human performs), rewriting the settings, the installation, the steps after installation, and checking the distributed copies. It determines the package manager from the lockfile, and keeps the form of the version specification. It also updates `@specdojo/docs-lint` and `@specdojo/docs-site` if they are declared. It does not run `git commit` or `git push`.

The tool checks only the `.specdojo/` in the same directory as `package.json`. When there are no settings next to `package.json`, it shows with `WARN`, together with both places, that the migration notices and the distributed copies are not checked. In that case, read the CHANGELOG and check them by hand.

It returns the exit code of the tool (0: completed, 1: failed, 2: stopped at a step that a human performs or waiting for confirmation). When the tool cannot be obtained or started, for example because of a network failure, it shows the reason and the command to run by hand, and stops with exit code 1.

### 2.1. Checking only the distributed copies

```bash
npx specdojo update --files-only
npx specdojo update --files-only --dry-run --no-interactive
npx specdojo update --files-only --apply-unmodified
```

This processing does not query npm; it compares the originals of the installed version with the distributed files. It cannot be used together with `--to`.

- The targets are the agent definitions, skills, and rules of the providers in use, and the existing `lefthook.yml`, workflow, `.devcontainer/`, scripts in `.specdojo/host/`, and entry points of the hooks. `tools/specdojo-evidence-scan.mjs`, which the workflow uses, is also compared in an environment that has no `lefthook.yml` and uses only the workflow. For the distributed files that are generated, the settings of the adopting repository are used; when the conditions cannot be read, the reason is shown and the comparison is skipped. `.vscode/extensions.json`, which is mixed with the content of the user, is not compared.
- The files of the coordinator placed with `config scaffold --coordinator` are also compared. In a repository without a coordinator, they are not shown as missing files. Files of the coordinator that were copied by hand and are not in the record of distributed copies are not compared.
- In the dialogue, it shows the difference and asks for `y` (apply), `n` (skip), `a` (apply all the rest), or `k` (keep the local file / do not add). For `k`, enter a reason that is not empty. `n` skips only this time, and does not record a decision. The default is to skip. When it is not a TTY, and with `--no-interactive`, a list is shown.
- `--apply-unmodified` does not automatically overwrite the files for which a decision to keep needs to be revisited; it updates, without asking, the copies that are unmodified since distribution according to the record, and adds, without asking, the newly distributed files (files that are neither in the repository nor in the record). Modified copies and copies of unknown origin are left to the dialogue or the list. `--dry-run` rewrites nothing, including the record.
- Files that do not exist are shown separately by origin. A newly distributed file is shown in the list of differences as `new distributed file`, and is added with `y` in the dialogue or with `--apply-unmodified`. A file that is in the record but does not exist (removed by the user) and a file recorded as left absent are not added, and are shown in a separate list with the reason. To bring them back, use `npx specdojo config scaffold --provider <name>`. It adds all the missing files of that provider without overwriting existing files. For a provider that is given no work, the guidance shows the command with `--files-only` so that it is not added to the assignments. A provider with no files in the repository is not checked, and `update` never adds it. Bring back the files of the coordinator with `npx specdojo config scaffold --coordinator --provider <name>`.
- Finally, it shows the changed files, the remaining distributed files with the breakdown by origin, what to compare by hand, and the migration notices that apply.

### 2.2. Record of distributed copies

`init`, `config scaffold` (`--provider`, `--lefthook`, `--github-actions`, and `--coordinator`), `devcontainer scaffold`, `devcontainer host-script`, and `update --files-only` record in `.specdojo/distributed-files.json` the path and the SHA-256 of the content of each distributed file, and the version that distributed it. Commit the record to the repository, so that the judgment is the same in another clone.

```json
{
  "version": 1,
  "files": {
    ".agents/skills/specdojo-onboarding/SKILL.md": {
      "sha256": "<64 lowercase hexadecimal digits>",
      "specdojo_version": "0.19.0"
    }
  }
}
```

- Only the distributed files, and existing files with the same content as what is distributed, are recorded. An existing file whose content differs from what is distributed is not recorded, because it is unknown whether it was modified. `.vscode/extensions.json` is not recorded, because it is written mixed with the content of the user. The playbook of the coordinator is not recorded either, because it is a document that the user keeps adding to.
- `update` and `doctor` regard a file as “a copy that has not been modified since distribution” if its current content has the same hash as in the record, and as “a modified copy” if it differs. The record takes priority over the comparison with the original of the previous version. For this reason, the two can be distinguished even within the same version (`--files-only`).
- The record of the copies before an upgrade is handled by the update tool, and the final `update --files-only` records the copies that have the same content as the new version. When comparing with `--files-only` alone, a difference without a record is treated as a copy of unknown origin (`unknown`).
- A file that does not exist is regarded as a newly distributed file if it is not in the record either, and as a file removed by the user if it is in the record. In an old repository that has no record at all, the two cannot be distinguished, so every file that does not exist is treated as a newly distributed file. This is because adding a file does not overwrite existing files, and the same run creates the record, after which the files are treated the same way. Record the files you do not want with `k` in the dialogue.
- Distributed files that are generated from the settings, such as `lefthook.yml`, the workflow, and `.devcontainer/`, are treated differently only when no file of the same group is in the record. A file that does not exist is not added without asking; it is shown in the list of differences as `not in this repository`. To add it, choose `y` in the dialogue. Once the group has a record, such a file is treated as a newly distributed file, as above.
- Even when a file is rewritten with the same content, the version in the record stays the version that first distributed it.

#### 2.2.1. Differences kept on purpose

In the dialogue of `npx specdojo update --files-only`, select `k` and enter the reason (e.g. “Use the shared agent definition”). For a file that does not exist, you can also record “do not add” with the same choice. You do not need to edit the JSON by hand.

The decision is saved in the optional top-level `retained` of `version: 1`, as `local_sha256` (`null` when the file does not exist), `source_sha256`, `specdojo_version`, and `reason` for each path. It is recorded separately from `files`, written at distribution, so a manual correction that was kept is not treated as an unmodified copy.

While the original and the local file are as they were at the time of the record, `doctor` and `update --files-only` do not count the file as a difference or as a candidate not yet added. When the original or the local file changes (including deletion and addition), they show the recorded reason and guide you to revisit it with `npx specdojo update --files-only`. When only the version number changed and the original is the same, nothing is reported. The names of the working folder and its parent, which appear in the generated files of `.devcontainer/`, are not included in `source_sha256`, so the decision stays valid in a clone or worktree with a different name or location (a record made by a version before this calculation is valid in a folder with the same names as when it was recorded). When revisiting, either apply the original with `y` and cancel the decision, or record the reason and hash again with `k`. `--dry-run` and the non-interactive list do not record a decision.

Previous records of `version: 1` can also be read. An old CLI version ignores the added `retained` and reads the record as before, but it does not suppress the differences, and the decision may be lost when it rewrites the record. Use a version that supports `retained` for operations that save a decision.

### 2.3. Migration notices (notice)

This is the mechanism for telling the projects of an adopting repository about the migration work after an upgrade (such as moving records in an old location). The notices are in `templates/notices/<id>.yaml` of the npm package, and their form is defined in `docs/specdojo/schemas/v1/notice.schema.yaml`. `specdojo doctor`, and `specdojo update` when it has finished, show the notices that apply to each project in the settings, and `notice apply` files them in your own register as todos.

| Command        | Use                                                                             | Example                                              |
| -------------- | ------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `notice list`  | Shows, for each project, the notices that apply and have not been filed yet     | `specdojo notice list`                               |
| `notice apply` | Files the notices that apply in the register of the project as todos, only once | `specdojo notice apply --project prj-0001 --dry-run` |

```bash
npx specdojo notice list --all
npx specdojo notice apply --project prj-0001 --dry-run
npx specdojo notice apply --project prj-0001 --commit
```

| Option                  | Target  | Use                                                                                                                                                                                                       |
| ----------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--project <projectId>` | Both    | The target project. When omitted, all projects in the settings for `list`; for `apply`, `SPECDOJO_PROJECT`, the name of the current branch, `current_project`, and the first of `projects`, in this order |
| `--all`                 | `list`  | Also shows, with their status, the notices that have been filed, do not apply, or are outside the version range                                                                                           |
| `--id <noticeId>`       | `apply` | Files only this notice (can be repeated)                                                                                                                                                                  |
| `--dry-run`             | `apply` | Shows the tickets and register events that would be filed, and writes nothing                                                                                                                             |
| `--commit` / `--by`     | `apply` | Passed to `register add` (commits, and in a project that uses synchronization, pushes to the dedicated branch)                                                                                            |

- The definition of a notice consists of the ID, the title, the range of target versions (`versions.min` or later, and before `versions.below`), the judgment of whether it applies (`applies_when`), what to do (`steps`), how to confirm completion (`verification`), and the template of the title and done criteria of the todo to file (`todo`).
- The judgment is written only with declarative conditions. The following are combined with `all` or `any`: `path_exists`; `path_missing`; `dir_has_files` (there is at least one file somewhere under it); `dir_has_direct_files` (there is a file directly under it); `files_match` (there is a file that matches the form of the name; `*`, `?`, and `[...]` within each path segment, and `**` for any depth); `files_contain` (judges the content of the files that match `glob` with the JavaScript regular expression in `pattern` (`u` flag); symlinks, `node_modules`, `.git`, `secrets/`, `.env`, and `.env.*` are excluded); and `config_key_present` and `config_key_missing` (items of the project in the settings). In paths, `{base_path}`, `{execution_path}`, `{project_register_path}`, and `{project_id}` are replaced with the values of the project. Paths that point outside the repository and symlinks are not followed. There is no judgment that runs an arbitrary command.
- The marker `` `notice:<id>` `` is left in “Inputs” of the filed ticket. A notice whose marker is in a ticket of the register (in a project that uses synchronization, also in the register on the local synchronization branch and on its tracking branch brought in with `git fetch`) is regarded as filed; it is not shown, and is not filed twice. A notice that no longer meets the judgment (the migration has been finished) is not shown either.
- The filing is performed in one recording operation of `register add --batch`, which fills in the overview, the done criteria (`todo.done_criteria` and `verification`), and the table of work items (`steps`). The text that the CLI adds and the table columns are written in the language selected with `output_locale` in the settings ([[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]]). The body of the notices is not translated.
- When loading the settings stops (for example, because `register_sync`, abolished in 0.19.0, remains), `notice list` and `doctor` still judge and show the notices with the settings before validation, then output the loading error (the cause and how to fix it), and end with exit code 1. `notice apply` cannot file when the settings cannot be read, so fix the settings first.

- A notice with `before_update: true` is also evaluated by `update` before it installs the new version (“the steps before installation” in “update” in this document).

| Notice ID                       | Version         | Condition                                                                                                                                                                                                                                                                                                               | What to do                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------------------- | --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `records-migration-0-15`        | 0.15.0 or later | There are records in the 0.10 form (`exec/plans`, `results`, and `evidence`) or the 0.14 form (runs that repeat the item ID and runs named with the item ID as is, Job runs with `JBR-`, events directly under the directory, `jobs/runs`, reports, routines, stops, and watch with their former names, and old trials) | Align everyone's CLI version, and move the records starting from `node node_modules/specdojo/dist/migrations/migrate-records.js --project <id> --dry-run`. Move and stage them stage by stage, and do not commit. In a project with the dedicated branch of exec-events enabled, run only the `events` stage in the worktree of the dedicated branch (the `deferred` steps) |
| `register-sync-removal-0-19`    | 0.19.0 or later | The project in the settings has `register_sync`                                                                                                                                                                                                                                                                         | Go back to 0.18.0, run `register branch-push` in all clones to publish the records, and then merge them into the integration branch with `register branch-merge`. Create the two branches of `sync` from the integration branch, rewrite the settings to `sync`, and then upgrade to 0.19.0                                                                                 |
| `legacy-agent-settings-0-19`    | 0.19.0 or later | There is `.specdojo/exec-agent.yaml`                                                                                                                                                                                                                                                                                    | Move the values to `.specdojo/exec-defaults.yaml` and delete the old file. For `rate_limit_policy` in `exec-strategy-*.yaml`, follow the `agent settings` line of `doctor`                                                                                                                                                                                                  |
| `yaml-modeline-schema-url-0-19` | 0.19.0 or later | The repository has no `docs/specdojo/schemas/v1`, and a YAML file under the `base_path` of a project has a modeline that points to a schema in `specdojo/schemas/v1/` by a relative path                                                                                                                                | Rewrite the modelines to the public URL with the migration script (`node_modules/specdojo/dist/migrations/migrate-schema-modelines.js`). Check the targets and the count with `--dry-run` first                                                                                                                                                                             |
| `glossary-status-required-0-23` | 0.23.0 or later | Under `docs/` or the `base_path` of the project, there is a glossary (a YAML file with `type: glossary`) without `status` at the root                                                                                                                                                                                   | Add `status: draft` at the root (`ready` only for a glossary that a person has finalized). Glossaries in product repositories are not judged, so check them in the steps                                                                                                                                                                                                    |
| `yaml-based-on-check-0-23`      | 0.23.0 or later | The settings have `catalog_path`, and under `docs/` there is a YAML file with a non-empty `based_on` at the root or in `x-spec-meta` (whether it points outside the range is not judged)                                                                                                                                | Run `specdojo catalog validate`, and fix the documents with `based_on` errors by adding the item to `depends_on` in the catalog or removing it from `based_on`                                                                                                                                                                                                              |
| `run-logs-untracked-0-23-1`     | 0.23.1 or later | There are execution logs (`*.log`) under `runs/` of the project, and `.gitignore` does not have the line for logs that `config init` adds (`runs/**/*.log`); whether Git tracks the logs is not judged                                                                                                                  | Add the lines to `.gitignore` with `config init`, and untrack the tracked logs and metrics with `git rm --cached` (“Untracking logs and metrics from Git” in the [[specdojo:plan-result-lifecycle-guide\|plan/result Life Cycle Guide]])                                                                                                                                    |

## 3. devcontainer

`devcontainer` is the subcommand for building the `.devcontainer/` environment of an adopting repository. It generates an isolated container environment for starting the orchestrator, such as in a VS Code Dev Container.

| Command                    | Use                                                                              |
| -------------------------- | -------------------------------------------------------------------------------- |
| `devcontainer scaffold`    | Generates the set of configuration files in `.devcontainer/`                     |
| `devcontainer host-script` | Writes the main script for connecting from the host to tmux to `.specdojo/host/` |

### 3.1. devcontainer scaffold

`devcontainer scaffold` generates `devcontainer.json` and `post-create.sh` with the CLIs of the specified providers and the requested additional features built in. It also generates a sample script for connecting to an always-on host and keeping a tmux session (`.devcontainer/remote-host/specdojo-tmux.sh.sample`), and a sample of the SSH settings on the connecting side (`.devcontainer/remote-host/ssh-config.sample`). You can specify `claude`, `codex`, `copilot`, `opencode`, and `antigravity` as providers. When `--editor emacs` / `--editor vim` is specified, `emacs/init.el` for Emacs / `vim/vimrc` for Vim is also generated, respectively. The Dev Container is an optional execution environment, not a required step that replaces an existing Node.js environment.

Main options:

| Option                    | Use                                                                         |
| ------------------------- | --------------------------------------------------------------------------- |
| `--preset <name>`         | Applies the configuration of `minimal` / `recommended` / `full` as a whole. |
| `--provider <names>`      | Specifies the providers, separated by commas as in `claude,codex`.          |
| `--editor <names>`        | Adds editors and their initial settings, as in `emacs,vim`.                 |
| `--ollama`                | Adds the settings for connecting to Ollama (environment variables).         |
| `--cron`                  | Installs cron, and checks when attaching that the service is running.       |
| `--tmux`                  | Installs tmux.                                                              |
| `--workspace-name <name>` | Overrides the name of the parent directory used inside the Dev Container.   |
| `--host-port <port>`      | Fixes the host port on which the docs site is published.                    |
| `--force`                 | Overwrites `.devcontainer/` when it already exists.                         |
| `--dry-run`               | Displays the files that would be created without actually creating them.    |

The differences between the presets are as follows. Select a preset separately from the providers; you can additionally specify `--ollama`, `--cron`, `--tmux`, and `--editor` individually.

| preset        | Content                                                                                                                                                                                                         |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `minimal`     | The minimal configuration needed for the CLIs of the selected providers and for SpecDojo to work. The same as when the preset is omitted.                                                                       |
| `recommended` | Adds to `minimal` `gh`, Emacs, Vim, tmux, ripgrep, fd, fzf, yq, shellcheck, shfmt, and VS Code extensions and settings for working on documents. fd can be used as the `fd` command from the `fd-find` package. |
| `full`        | Adds to `recommended` the Ollama connection and cron.                                                                                                                                                           |

```bash
# Generate a Dev Container that includes the CLIs for claude and codex
npx specdojo devcontainer scaffold --provider claude,codex

# Add the recommended settings for working on SpecDojo documents as a whole
npx specdojo devcontainer scaffold --provider claude,codex --preset recommended

# Add a development configuration that includes a local LLM and routines
npx specdojo devcontainer scaffold --provider claude,codex --preset full

# Specify additional options
npx specdojo devcontainer scaffold --provider claude --ollama --tmux

# Add the terminal version of Emacs, with settings that use only ready-to-use built-in features
npx specdojo devcontainer scaffold --provider claude --editor emacs

# Keep the previous path inside the container after changing the parent name on the host
npx specdojo devcontainer scaffold --workspace-name app1-workspace
```

When `.devcontainer/` already exists, nothing is written; specify `--force` only when you replace it. Before overwriting or generating for the first time, check the target files with `--dry-run`.

Specifying another provider in `init`, `config scaffold --provider`, or `devcontainer scaffold` after `.devcontainer/` was created does not change the container settings. When `devcontainer.json` has no settings for that provider, the steps to add them are shown, including the command that creates the files again.

The generated settings save the configuration directories of the providers in named volumes so that they remain available after the container is recreated, and do not directly mount the credentials, private keys, or `.env` of the host. The user authenticates inside the generated container when necessary; there is no automatic login.

The time zone of the container (`containerEnv.TZ`) is `run.register_date_timezone` in the settings of the project. When the settings do not have it, nothing is written and the container stays in UTC. When there is no project yet, the time zone of the environment that runs the command is used (nothing is written for UTC). `update` does not suggest changing back a `TZ` you edited by hand, or adding `TZ` to a `devcontainer.json` without it.

The generated `devcontainer.json` mounts the parent directory of the adopting repository on `/workspaces/<parent name>`. Other files in the parent directory are also visible from the container, so do not place files that you do not want to expose to the container in the same parent directory. The parent name can contain only alphanumeric characters, `.`, `_`, and `-`; if it contains other characters, it is an error. In that case, specify a valid name with `--workspace-name <name>` (the same applies to `specdojo init --devcontainer`). See “Generating a Dev Container (optional)” in the [[specdojo:remote-host-development-guide|Always-On Host Operation Guide]] for the reason for the mount, the settings of `safe.directory` and `shutdownAction`, and the cautions when recreating after changing the parent name.

Only when the `codex` provider is specified, `--security-opt=seccomp=unconfined` is added to `runArgs` of the generated `devcontainer.json`. This is because the default seccomp profile of Docker refuses the creation of the user namespace that bubblewrap, bundled with Codex, uses when creating the sandbox. This setting disables the syscall filter for the whole devcontainer and weakens the isolation of the container, but it does not grant additional Linux capabilities, and does not expose system paths such as `/proc` and `/sys` that Docker protects. `--security-opt=systempaths=unconfined` is not used, because it would widen the range that is left unprotected even further.

In addition, the base image `mcr.microsoft.com/devcontainers/typescript-node:22` includes the system bubblewrap. Codex gives priority to `bwrap` in PATH over the bundled version, but with the system version, when mounting `/proc`, which Docker protects, fails, the workaround processing of Codex does not work and the sandbox cannot be started (it stops with `bwrap: Can't mount proc on /proc: Operation not permitted`, because the error text of the system version differs from `/newroot/proc`, which Codex expects). For this reason, the post-create processing of the `codex` provider removes the `bubblewrap` package only when it is installed, so that the bwrap bundled with Codex is used. If the removal fails, a warning is displayed and the remaining post-create processing continues.

Continue to use the sandbox of Codex itself, and confirm that writing outside the permitted range is refused with `workspace-write`. When only providers other than `codex` are specified, the removal of bubblewrap and the change to seccomp are not added, and the default seccomp profile of Docker is kept.

Named volumes are generated with names of the form `<repository>-specdojo-*`. `<repository>` is the name of the target directory of scaffold, normalized to lowercase characters that can be used in a Docker volume name. They are not shared with the repository of SpecDojo itself or with other adopting repositories, and are reused only when the Dev Container of the same repository is recreated. Sharing fixed names would allow a login to be reused, but accounts could not be separated for each project, and container-specific Git settings such as `safe.directory` would be mixed, so separation is the default. The volume names are determined from the directory name at the time scaffold was run, and are fixed in the generated `devcontainer.json`. Even if the directory is renamed later, the volumes do not change. On the other hand, if you scaffold a repository with the same directory name in another place (e.g. `app` of another organization), the volume names are the same, and the credentials are shared. When you want to separate them, rewrite `source` in `mounts` of `devcontainer.json` to a unique name after generation.

The storage locations are as follows. “Always” means that it is mounted regardless of the specified providers. When `worktree_base` points outside the parent directory, a warning is output and the worktrees are not placed in a volume. See “Generating a Dev Container (optional)” in the [[specdojo:remote-host-development-guide|Always-On Host Operation Guide]] for the reason for placing worktrees and `node_modules` in volumes, and the cautions on updating dependencies and recreating the container.

| Target                                     | Storage location in the container         | volume name                           | Condition              |
| ------------------------------------------ | ----------------------------------------- | ------------------------------------- | ---------------------- |
| Container-specific Git settings            | `/home/node/.config/git`                  | `<repository>-specdojo-git`           | Always                 |
| Worktrees of exec                          | The directory `worktree_base` points to   | `<repository>-specdojo-worktrees`     | Always                 |
| Dependencies of the adopting repository    | `node_modules` of the adopting repository | `<repository>-specdojo-node-modules`  | Always                 |
| Settings and authentication of GitHub CLI  | `/home/node/.config/gh`                   | `<repository>-specdojo-gh`            | `recommended` / `full` |
| Settings and authentication of Claude Code | `/home/node/.claude`                      | `<repository>-specdojo-claude`        | `claude` provider      |
| Settings and authentication of Codex       | `/home/node/.codex`                       | `<repository>-specdojo-codex`         | `codex` provider       |
| Settings and authentication of Copilot     | `/home/node/.copilot`                     | `<repository>-specdojo-copilot`       | `copilot` provider     |
| Settings of OpenCode                       | `/home/node/.config/opencode`             | `<repository>-specdojo-opencode`      | `opencode` provider    |
| Authentication and app data of OpenCode    | `/home/node/.local/share/opencode`        | `<repository>-specdojo-opencode-data` | `opencode` provider    |
| Settings of Antigravity                    | `/home/node/.config/antigravity`          | `<repository>-specdojo-antigravity`   | `antigravity` provider |
| Settings and authentication of Antigravity | `/home/node/.gemini`                      | `<repository>-specdojo-gemini`        | `antigravity` provider |

The API key of OpenCode is stored in `/home/node/.local/share/opencode/auth.json`, and remains in the `opencode-data` volume, separate from the settings.

`post-create.sh`, and `post-start.sh` at every startup, call the common `prepare-agent-dirs.sh`. It creates the Git and agent configuration directories that become volumes in the selected configuration, and sets their owner to the container user and their permissions to 700. The global Git config is set to 600, and an include of `~/.gitconfig`, which Dev Containers copied, is added at the beginning without duplication. The file on the host itself is not mounted.

When attaching, `postAttachCommand` uses `kill-stale-vscode.sh` to clean up old VS Code Servers, known extension hosts and file watchers, and processes such as language servers that have lost their parent. ptyHost and its descendants, and agent CLIs whose executable name is `claude`, `codex`, `agy`, `copilot`, or `opencode` and their descendants, are not stopped and are displayed as protected (including entry points with the same names started with Node.js). An old server is also protected when a shell under its ptyHost has a running child process. When there are no children, or only a tmux client, the old server is stopped. The latest server and the process trees that are connected are kept, and when the connection state cannot be examined, the server is left running. Immediately before stopping a process, its start time and connections are also checked again, and a process that was replaced after the list was made, or that has gained a connection, is not stopped. Only when you also want to stop terminals and CLIs, manually use `bash .devcontainer/kill-stale-vscode.sh --include-terminals` (can be combined with `--dry-run`). You can also manually use `bash .devcontainer/kill-stale-vscode.sh --list` (a list) or `--dry-run` (the candidates to stop). Only in a configuration that includes cron, `ensure-cron.sh` is also generated, and starts cron when attaching if it is not running. If cron is not installed, nothing is done.

`post-create.sh` installs the D2 CLI that the documentation site uses into `~/.local/bin` with `install-d2.sh`. It is not reinstalled when the correct version is present. For what happens when it fails, and for how to add it to an existing `.devcontainer/`, see “Default settings of the editor, tmux, and the container” in the [[specdojo:remote-host-development-guide|Always-On Host Operation Guide]].

For the documentation site, `appPort` and the label in `portsAttributes` are set. The port inside the container is fixed at 5173, the default of `npm run docs:dev`. The port on the host is decided in the following order, and how it was decided is shown. `--dry-run` shows the same result.

1. The value of `--host-port` (`--devcontainer-port` for `init`). It is written as a fixed port. If it is in use, a warning is shown (inside a container, the ports of the host cannot be checked).
2. The fixed port that the current `.devcontainer/devcontainer.json` assigns to 5173, so that recreating with `--force` does not change it.
3. If there is neither, no number is written. The host script (`devcontainer host-script`) chooses a free port when it creates the container.

| Port on the host | Value of `appPort`                                                           |
| ---------------- | ---------------------------------------------------------------------------- |
| Not fixed        | `["127.0.0.1:${localEnv:SPECDOJO_DOCS_PORT:5173}:5173"]`                     |
| Fixed to 5173    | `[5173]`                                                                     |
| Fixed to another | `["127.0.0.1:<port>:5173"]` (also written in the label in `portsAttributes`) |

All of them are published on `127.0.0.1` only. `LocalForward` in the sample SSH settings is written only for fixed ports. For how to keep the same port, and how to switch an existing project with a fixed port, see “Host port of the docs site” in the [[specdojo:environment-setup-guide|Environment Setup Guide]].

For connecting from the container to the host, `--add-host=host.docker.internal:host-gateway` is included in `runArgs` of every configuration. The additional scripts are also covered by the record of distribution and by the comparison of `update --files-only`.

By default, personal settings of editors and shells are not embedded in the output of scaffold. If you set `dotfiles.repository`, and `dotfiles.targetPath` and `dotfiles.installCommand` as necessary, in the User Settings on the side that runs Dev Containers of VS Code, the dotfiles are installed automatically when the container is created. The URL of your personal repository is not recorded in the generated `devcontainer.json`.

When `--editor emacs` is specified, the terminal version of Emacs, ripgrep, LSP servers for TypeScript, Markdown, YAML, and Bash, and `.devcontainer/emacs/init.el` are added. The initial settings use only built-in features of Emacs, and set backspace with `C-h`, UTF-8, line numbers, matching parentheses, the terminal mouse, backups and auto-saves outside the working tree, and automatic connection of Eglot in supported files.

post-create places a template only when the user has no settings, and does not overwrite settings already placed by dotfiles and so on. The template of Vim (`.devcontainer/vim/vimrc`) is copied to `~/.vimrc` only when neither `~/.vimrc` nor `~/.vim/vimrc` exists. See “Generating a Dev Container (optional)” in the [[specdojo:remote-host-development-guide|Always-On Host Operation Guide]] for the placement conditions, the destination, and how to change the default values for Emacs. Unless the copied file is deleted, changes to the template are not reflected even when post-create is run again.

See the same section also for the VS Code extensions that the `recommended` / `full` presets add, and for the associations of formatting and schemas. The existing recommendations in `.vscode/extensions.json` are kept, and only the missing IDs are inserted into a file that has comments or trailing commas. When the file cannot be read, it is not rewritten; a warning lists the IDs to add by hand, and the other files are created. When a preset is specified together with an individual `--editor` or `--tmux`, both are applied without duplication.

### 3.2. devcontainer host-script

`devcontainer host-script` writes to the workspace the main script for entering a tmux session in the devcontainer from an always-on host (`.specdojo/host/devcontainer-tmux.sh`).

```bash
npx specdojo devcontainer host-script
```

Main options:

| Option      | Use                                                                      |
| ----------- | ------------------------------------------------------------------------ |
| `--dry-run` | Displays the files that would be created without actually creating them. |

The script is written with execute permission (`0o755`), and its content does not change even when the command is run multiple times with the same version. An existing script is overwritten, so your changes to it are not kept. To keep them, review the difference with `update --files-only` instead. When run, the script looks for a container whose `devcontainer.local_folder` label matches and enters tmux, and runs `devcontainer up` only when there is no container. If the host port of the documentation site is not fixed, it then passes the port in `SPECDOJO_DOCS_PORT`, or a free one from 5173 to 5199. Before entering tmux, it shows the URL of the documentation site and, over SSH, the `LocalForward` line. When a stopped container cannot start because its port is taken, it shows the reason and the commands for recreating the container, and ends. When the working directory or the user to run as cannot be determined, it outputs the cause to stderr and ends. See “Generating a Dev Container (optional)” in the [[specdojo:remote-host-development-guide|Always-On Host Operation Guide]] for the supported OSs, the wrapper on the host side, and specifying `SPECDOJO_NODE_BIN`.

## 4. Related guides

| Details                               | See                                                           |
| ------------------------------------- | ------------------------------------------------------------- |
| Tools needed before installation      | [[specdojo:environment-setup-guide\|Environment Setup Guide]] |
| Overview of the CLI and initial setup | [[specdojo:waza-guide\|Waza Guide]]                           |
| Agent settings                        | [exec Configuration Guide](../guides/exec-config-guide.md)    |
