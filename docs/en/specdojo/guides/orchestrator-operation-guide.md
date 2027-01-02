---
specdojo:
  id: specdojo:orchestrator-operation-guide
  type: guide
  status: draft
  translated_from:
    locale: ja
    source_hash: 8f88c54af2e06028461ec76477f5074161c46d3ca7ef1d9fe2360cd24a3c4a7f
    date: "2027-01-02"
---

# Orchestrator Operation Guide

This guide explains how to use `specdojo-orchestrator`, the interactive orchestrator agent that runs the `specdojo` CLI from a conversation. It covers how to start it, how to proceed with the dialogue, execution that involves approval, safety constraints, and the structure of the configuration files. See the [[specdojo:command-reference|CLI Command Reference]] for the details of individual commands, and the [[specdojo:waza-guide|Waza Guide]] for the overall picture of the CLI.

**Audience**

- Users who want to proceed with the execution management of `specdojo` projects (registering, planning, executing, and checking the status) through dialogue instead of typing CLI commands directly
- Maintainers of SpecDojo itself who change the distribution originals of the orchestrator's instruction body and skills (only `Structure of the configuration files` applies to them)

**What you will learn from this document**

- The position of the orchestrator, the startup scripts, how to use it from VS Code, the dialogue flow, the handling of approval and safety, and the structure of the configuration files

**What to read next**

- See the [[specdojo:exec-operation-guide|exec Operation Guide]] for operating task execution, and the [[specdojo:register-operation-guide|Register Operation Guide]] for operating the register.
- See the [[specdojo:register-operation-guide|Register Operation Guide]] for overnight operation (`orchestrator night`), and the [[specdojo:exec-watch-guide|Execution Watch Guide]] for operating the watch (`watch-*`).
- See the [[specdojo:orchestrator-skill-guide|Orchestrator Skill Guide]] for the situations in which skills are used and the steps for changing them.

## 1. Position of the orchestrator

`specdojo-orchestrator` is a control tower agent that reads the intention from the dialogue with the user, and composes and runs the corresponding `specdojo` subcommands (such as `register` / `exec` / `catalog` / `schedule` / `routine`).

Its role differs from that of the edit / review agents that `specdojo exec run` starts.

| Viewpoint        | edit / review agent                        | `specdojo-orchestrator`                 |
| ---------------- | ------------------------------------------ | --------------------------------------- |
| Start            | Non-interactively from `specdojo exec run` | Dialogue with the user                  |
| Input            | One plan passed on standard input          | Conversation (free input)               |
| What it executes | Editing of deliverables or the result      | Execution of `specdojo` subcommands     |
| claim / complete | Does not execute                           | May execute them as `specdojo` commands |

See `Representative flow` in the [[specdojo:waza-guide|Waza Guide]] for the representative flow when operating the CLI directly. The orchestrator is suited to composing and running this representative flow in a conversation.

## 2. How to start

First place the provider settings and npm scripts by the steps in `Placing the settings in the user repository`. Once they are placed, the following npm scripts are added to `package.json` according to the chosen provider.

| Script               | CLI            | Agent model                                   |
| -------------------- | -------------- | --------------------------------------------- |
| `orch:sonnet`        | Claude Code    | `sonnet`                                      |
| `orch:opus`          | Claude Code    | `opus`                                        |
| `orch:sonnet:attach` | Claude Code    | `sonnet` (`attach`, experimental)             |
| `orch:opus:attach`   | Claude Code    | `opus` (`attach`, experimental)               |
| `orch:luna`          | Codex          | `gpt-6-luna`                                  |
| `orch:sol`           | Codex          | `gpt-6.1-sol`                                 |
| `orch:agy`           | Antigravity    | `gemini-pro-orchestrator`                     |
| `orch:agy-neon`      | Antigravity    | `gemini-pro-orchestrator-neon`                |
| `orch:opencode`      | OpenCode       | `model` in the definition of the placed agent |
| `orch:copilot`       | GitHub Copilot | Not specified in the start command            |

`orch:codex` (0.4.0 and earlier) and `orch:terra` (0.4.5 and earlier; succeeded by `orch:luna`), which old versions created, are not deleted or overwritten automatically. Run `config scaffold --provider codex` again to add the new scripts, confirm that you can start with the new names, and then delete the old scripts from `package.json`. See “Two-part structure of the agent rosters and migration” in the [[specdojo:exec-config-guide|exec Configuration Guide]] for how to correct the model of an existing `orch:sol`.

Choose among them according to the purpose.

```bash
# Normal dialogue (default model)
npm run orch:sonnet

# Frontier model when complicated decisions are needed
npm run orch:opus
```

The frontier model is `opus` for Claude Code and `gpt-6.1-sol` for Codex. For normal operation, use the respective defaults, `sonnet` / `gpt-6-luna`.

When it starts, the orchestrator checks the state of the project without waiting for input from the user, then gives a short greeting and suggests one next step. This comes from one line of instruction that specdojo passes at startup; it is not treated as an approval from the user, and the orchestrator only reads. The greeting does not appear when you pass a first instruction in the arguments for the provider CLI, or when you continue a previous conversation with `--continue` or the like. When you never want it, add `--no-greeting` before `--` in `orch:*` of `package.json`. See `orchestrator launch` in the [[specdojo:command-reference-orchestrator|CLI Command Reference (Orchestrator)]] for how it is passed and the conditions under which it does not appear.

When you want to be notified of changes in the register during the dialogue, start with `specdojo orchestrator attach` (experimental) instead of `specdojo orchestrator launch`. `launch` only starts the provider CLI, while `attach` wraps the started TUI in a PTY and notifies you of changes in one line. The notifications require the optional dependency `node-pty`. For Claude Code, you can use `npm run orch:opus:attach` or `npm run orch:sonnet:attach`. No `attach` scripts are added for other providers, because checks on real CLIs are still outstanding. In a normal project, it notifies you only of filings from other projects and other people. When you also want to be notified of your own recording and of other people's starts and completions, add `--notify all`. Filings by other people are distinguished by comparing `user.email` of your local Git with the email of the commit author, so set `user.email` beforehand. If `sync` of the register is enabled, it fetches the dedicated branch from the remote every 5 minutes. See `orchestrator` in the [[specdojo:command-reference-orchestrator|CLI Command Reference (Orchestrator)]] for the arguments and the content of the notifications.

When you start `claude` with `attach`, a one-line signal to resume is entered if it remains stopped after the usage limit is reset. If the standard automatic continuation of Claude Code works first, the signal is not entered. The signal is not an approval, and the orchestrator may continue only work that has already been approved. Pushes, releases, and so on wait for the approval of the user, as before. When you do not want your usage quota to be used while you are away, add `--no-resume-after-limit`. The standard automatic continuation is a separate setting, so stop it on the Claude Code side.

`tools/worktree/open-agent-worktree.sh`, which creates a worktree with a fixed name and starts there, exists only in the repository of SpecDojo itself (specdojo-cli) and is not included in the npm package. Even when started with this script, the project settings and `repos[].path` are resolved relative to the main worktree. See `npm scripts` in the [[sysd-orchestrator-agent-settings|SpecDojo Orchestrator Agent Settings]] only for the mechanism for resolving the main worktree. For the script names and models, the table above is authoritative.

Since v0.10.0, declare code and documents that are only to be read in the top-level `references` of `specdojo.config.json`, for example as `"references": { "library": { "path": "../shared-library" } }`. The location on each machine can be replaced with `path` of the same alias in `specdojo.local.config.json`, and aliases that exist only locally can also be added. Check the resolved path and the `read-only` display with `specdojo config show` before starting. The paths of references are also relative to the main worktree.

`references` are not targets of editing or filing. See “Keys of `references`” in the [[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]] for the range of reading and the refusal of editing for each provider, and the constraints on access through a shell.

### 2.1. Placing the settings in the user repository

Place the provider settings and npm scripts in the user repository with the following command. If you chose a provider in `specdojo init`, they are already placed. `init` also places the settings of the providers you did not choose, so when you use one later, this command adds its npm scripts and work assignments (when the agent roster and `exec-defaults.yaml` exist).

```bash
npx specdojo config scaffold --provider <name>
```

The settings of the orchestrator are placed in the following locations for each provider. Existing files are not overwritten unless `--force` is added.

| provider      | Instruction body and agent definition                                                                                        | Permission and connection settings                                                                                                  |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `claude`      | `.claude/agents/specdojo-orchestrator.md`                                                                                    | `.specdojo/claude/settings.orchestrator.json`                                                                                       |
| `codex`       | `.specdojo/codex/orchestrator.md` (instructions that `orch:*` passes at startup), `.codex/agents/specdojo-orchestrator.toml` | `.codex/rules/specdojo.rules` (command rules common to the roles)                                                                   |
| `opencode`    | `.opencode/agents/specdojo-orchestrator.md`                                                                                  | Permissions are `permission` in the agent definition. The connection and model are in `opencode.json` directly under the repository |
| `antigravity` | `.specdojo/antigravity/orchestrator.md` (instructions that `orch:*` passes at startup)                                       | `.specdojo/antigravity/settings.orchestrator.json`                                                                                  |
| `copilot`     | `.github/agents/specdojo-orchestrator.md`                                                                                    | No configuration file dedicated to the orchestrator is placed                                                                       |

See the [[specdojo:skill-reference|Orchestrator Skill Reference]] for the list of skills the orchestrator reads. See “Distribution and scaffolding of provider settings” in the [[specdojo:exec-config-guide|exec Configuration Guide]] for everything that is distributed, including what is for executors and reporters, and for the location of skills.

The `orch:*` scripts that scaffold adds go through `specdojo orchestrator launch`. At startup, it resolves `repos` of the target project and permits only the declared product repositories themselves as additional roots of the provider. When there is no `repos`, the provider command is as before. To pass additional arguments to an npm script, use `npm run orch:<name> -- <arguments>`; the arguments are passed as they are to the provider CLI.

With OpenCode too, only the declared roots are permitted at startup, and the configuration files are not changed. See `orchestrator` in the [[specdojo:command-reference-orchestrator|CLI Command Reference (Orchestrator)]] for how the permission is passed.

When you need an isolated environment, you can use `devcontainer scaffold` as an additional optional step. An existing `.devcontainer/` is not overwritten, and the settings directory of the provider is saved in a named volume. See `devcontainer` in the [[specdojo:command-reference-setup|CLI Command Reference (Setup and Settings)]] for details.

#### 2.1.1. Using it on Windows

The `orch:*` scripts work even when npm runs them with `cmd.exe`. `orch:sol`, `orch:luna`, `orch:agy`, and `orch:agy-neon` added by earlier versions contain `"$(cat …)"`, and with `cmd.exe` the body of the instructions is not passed. scaffold does not overwrite existing scripts, so correct them in the following order. If you use them only on Linux and macOS, you do not need to correct them.

1. Delete by hand from `package.json` the lines of `orch:*` that contain `$(cat`.
2. Run `npx specdojo config scaffold --provider codex` (`--provider antigravity` for antigravity) to add the new scripts that use `--prompt-file`.
3. Start with `npm run orch:sol` or the like, and confirm that the orchestrator reads the file of the instructions.

### 2.2. Using it from VS Code

You can also use the orchestrator from the various AI extensions of VS Code. The startup steps for each extension are as follows.

- **GitHub Copilot Chat**:
  After running `npx specdojo config scaffold --provider copilot` to place the settings, choose `specdojo-orchestrator` from the agent choices in the Copilot Chat panel of VS Code (`.github/agents/specdojo-orchestrator.md` is loaded).
- **Claude Code extension**:
  When you set `specdojo-orchestrator` in the `agent` key of the settings, the session starts as the orchestrator. Writing it in the shared `.claude/settings.json` affects all sessions of everyone who uses the repository, so writing it in `.claude/settings.local.json`, which holds each person's local settings, is recommended.

  ```json
  {
    "agent": "specdojo-orchestrator"
  }
  ```

- **Codex extension**:
  A mechanism for choosing a named agent definition in the Codex extension for VS Code (`Codex – OpenAI's coding agent`) has not been confirmed in the official documentation (unconfirmed as of 2026-10). Therefore, at the start of the conversation, pass the body of `.specdojo/codex/orchestrator.md`, which `config scaffold --provider codex` places, as the first instruction (prompt) and start the dialogue.

### 2.3. Starting Antigravity (agy)

Following the [Antigravity FAQ](https://antigravity.google/docs/faq) (checked on 2026-12-04), use the unmodified official CLI with the user's own login. A summary of permitted uses and prohibited matters is in the [[sysd-antigravity-agent-settings|Antigravity CLI Agent Settings]].

agy 1.4.12 or later, and the same version of `specdojo` as the one that generated the settings, must be on the PATH. After the user logs in with the official CLI, generate the settings in the repository and start.

```bash
npx specdojo config scaffold --provider antigravity --dry-run
npx specdojo config scaffold --provider antigravity
npm run orch:agy
# or
specdojo orchestrator launch --provider antigravity \
  --prompt-file .specdojo/antigravity/orchestrator.md -- --model gemini-pro-orchestrator
```

The instructions of `--prompt-file` are passed with `-i`, the argument of agy that passes the initial instructions and continues the dialogue. The startup process combines the orchestrator profile and the declared repositories into one `--settings` JSON, and passes them together with the cwd to `--add-dir`. `references` are permitted for reading only. It keeps `agentMode: ""`, `toolPermission: "request-review"`, and the confirmation of edits, and refuses secrets, Git metadata, and direct pushes.

For the non-interactive executor / reporter, use `specdojo agent launch --provider antigravity --role <edit|review|report> -- <agy arguments>`. `init` creates the corresponding members and command templates, and `config scaffold --provider antigravity` adds them when they are missing from existing files. `devcontainer scaffold --provider antigravity` prepares the installation of the official CLI and the persistence of the settings. Check the models with the user's own `agy models`.

`--global`, which generates user-level settings (common to all repositories), is not supported. If you need them, follow the manual steps in `node_modules/specdojo/templates/antigravity/README.md`.

If you are using npm scripts of an old version (those that start `agy` directly, those with `--dangerously-skip-permissions`, and those with the old names `orch:flash` and `orch:argon`), migrate in the following order. scaffold does not overwrite or delete existing npm scripts.

1. Run `config scaffold --provider antigravity` again to add `orch:agy` and `orch:agy-neon`.
2. Confirm that you can start with the added scripts.
3. Delete the old scripts from `package.json` by hand.

The array merging and priority with existing settings, and the range refused through a shell, need to be checked on the actual machine. For the verification steps for each role with harmless files and the constraints, follow the [[sysd-antigravity-agent-settings|Antigravity CLI Agent Settings]].

## 3. How to proceed with the dialogue

The orchestrator works on the basis of “propose → approve → execute”.

1. Identify the “target project” and “what you want to do (register, plan, execute, or check the status)” from the request. When it is ambiguous, narrow it down with questions.
2. Map it to the corresponding `specdojo` subcommand and arguments. If necessary, first check `--help` of the command.
3. Show what will be done, its content, and its impact (the files that change and where the commit goes). By default, do not show the command; show it when the user asks for it or when something did not work.
4. Execute operations that change state (such as filing, close, and `exec run`) after obtaining approval. When the impact is large, first propose `--dry-run`.
5. After execution, summarize the results (generated files, events, and the next work), and if necessary, point to or run a validation command (such as `specdojo exec validate`).

Commands that only read or check the status (`--help` / `list` / `status` / `where` / `validate` / `--dry-run`) are executed as they are after an explanation.

When you leave the policy to the orchestrator, as in “go with your recommendation” or “go ahead”, it continues within the entrusted range (such as filing, `exec run`, and closing items whose done criteria it has confirmed) without asking for approval each time, and reports all together. Even when entrusted, it asks for approval for pushes, releases, external settings, protected settings, exceptions to procedures, rewriting history, and decisions in which the recommendation depends on preference.

Even when the orchestrator itself does work that changes files or settings, it files an item in the register before starting, and records the background and the results in the ticket when it finishes. It asks for approval for the filing and for the work together, once. It does not file an item when it only answers a question or checks the status. If it proceeds without filing, tell it to “file an item before you continue”.

The language of the conversation and of the records (commit messages, and the titles, descriptions, and bodies of the items that are filed) follows `output_locale` in the settings (`ja` when it is not set). When you speak to the orchestrator in another language, only the conversation switches to that language; the language of the records does not change. The language of the kata is decided by a separate setting, `kata_locale`. See the [[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]] for the details of the settings.

See `Project resolution order` in the [[specdojo:waza-guide|Waza Guide]] for how the target project is determined. When the target cannot be identified in the conversation, the orchestrator confirms it.

### 3.1. When to use plan mode and register

The plan mode that AI tools such as Claude Code have and the project register (register) of `specdojo` differ in purpose and life cycle. In the dialogue with the orchestrator, it is important to understand the roles of both and use each appropriately.

#### 3.1.1. Differences in nature between plan mode and register

A plan created in plan mode is a “disposable draft” for organizing ideas and getting a rough idea of the work steps in the conversation. In Claude Code, it is saved under `~/.claude/plans/` by default, and the storage location can be changed with the `plansDirectory` setting. The plan modes of other AI tools, such as Codex and OpenCode, have the same position.

On the other hand, register is “the authoritative ledger of the repository”, which systematically records and tracks the decisions, issues, and work that arise while the project is in progress (see the [[specdojo:register-operation-guide|Register Operation Guide]] for details).

The following table contrasts the two from each viewpoint.

| Viewpoint                          | plan of plan mode (draft in the conversation)                                                   | Project register (register)                                                                                                                                                                                                                       |
| :--------------------------------- | :---------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Identification**                 | A random name (such as a UUID). Hard to refer to from outside the conversation or later         | A permanent ID, `PJR-<id>`. Can be traced from commit logs and other documents with `Refs:`                                                                                                                                                       |
| **Types**                          | No distinction of types (free text in Markdown)                                                 | Clear distinction of types (such as `decision`, `todo`, `issue`, `question`, `risk`, and `note`)                                                                                                                                                  |
| **Status transitions and events**  | No status management                                                                            | Explicit status transitions (such as `open` → `in-progress` → `review` → `done` / `decided`; see the [[specdojo:register-operation-guide\|Register Operation Guide]] for details), and tracking of the change history with `events/pjr-<id>.yaml` |
| **Connection to exec and commits** | No systematic link to the plan / result of exec or to Git commits                               | Connection to the plan / result of `specdojo exec` (see the [[specdojo:exec-operation-guide\|exec Operation Guide]]), and links to integration commits                                                                                            |
| **Recording of decisions**         | What was decided and how agreement was reached are buried in the conversation log and scattered | Reliable recording of the decision maker, the date of the decision, and the approval method (such as agreement, review, or delegation) with `decision`                                                                                            |
| **Permanence of history**          | Automatically deleted after a certain period (about 30 days by default in Claude Code)          | Managed permanently together with the Git history as tickets in the repository (`pjr-<id>-<topic>.md`)                                                                                                                                            |
| **Overview in a list**             | Hard to look across conversations or to list remaining issues                                   | The generated list (`generated/pjr-index.md`) and derived views let you see the overall status and remaining issues in a list                                                                                                                     |

#### 3.1.2. Flow of operation

When you proceed while talking with the orchestrator, operating so that information is promoted from plan mode to register as follows is recommended.

1. **Consideration and drafting in the conversation (plan mode)**: While you are considering the approach in dialogue with the orchestrator, use the plan mode of the AI tool to draft policies and work steps freely. Treat this plan as a disposable draft. Even when you want to keep a log at hand, specify a directory excluded from Git commits, such as `tmp/plans`, in `plansDirectory`, and do not commit it to the repository.
2. **Recording decisions to keep (register: decision)**: Do not leave design policies and important decisions agreed on in the conversation or plan mode in plan mode; write them into the register as tickets of type `decision`. Recording the decision maker, the date of the decision, and the approval method makes the background verifiable later.
3. **Determining the scope of work and the done criteria (register: todo)**: Register the scope of work to execute in the register as a ticket of type `todo`, and write the concrete work items and verification conditions considered in plan mode into the “Done criteria” section.
4. **Executing and tracking tasks (exec)**: Run `specdojo exec` for the registered todo, and proceed with changing and verifying the deliverables through the exec plan and result.

### 3.2. Working on one project with people who use different languages

When people who use different languages, such as Japanese and English, work on one project, decide on one language for the records, and let each person use their own language only in the conversation.

1. Agree on the language of the records, write `ja` or `en` in `output_locale` in the settings of the repository, and commit it. `output_locale` is a setting for the whole repository, and it cannot be changed in personal settings (`.specdojo/specdojo.local.config.json`).
2. Each person speaks to the orchestrator in their own language. Only the conversation switches to that language; the commit messages and the items that are filed stay in the agreed language.
3. Anyone who finds the records hard to read in the agreed language asks the orchestrator for a summary in their own language. The records themselves are not rewritten.

For example, when an English speaker asks for a summary of a ticket in a project whose `output_locale` is `ja`, the conversation goes as follows.

```chat
You: Please summarize PJR-7K2M in English.

Orchestrator: PJR-7K2M asks us to add a retry to the payment API call.
  It is in review, and one done criterion is still open: the timeout test.
  The ticket itself stays in Japanese.
```

Keep the location of the project documents (`base_path`) in one place as well. One project cannot be split between `docs/ja/` and `docs/en/`.

## 4. Safety and permissions

The approval of operations that change state or files follows `How to proceed with the dialogue`, and is also enforced in multiple layers by the permission mechanism on the CLI side.

- It does not make destructive changes or run `git push` directly.
- It performs `git commit` without approval when it is recording equivalent to that of the runner, such as status transitions of register and worktree integration. For changes it wrote itself (such as the implementation, settings, and normative documents), it shows the target files and the commit message, and commits after obtaining approval. Small fixes within the entrusted range are committed to a feature branch without asking, and then reported. It does not commit on `main`.
- It does not read credentials, private keys, `.env`, or `secrets/`.
- It does not fill in on its own project facts not established in the conversation (such as the owner, due date, and conclusion).
- Codex asks for approval when changing state, according to `approval_policy`. OpenCode permits only read-type `specdojo` commands, and confirms other `specdojo` executions each time.

The entry point for pushes is `npx specdojo guarded-push --project <id> [--repo <name>] [--branch <branch>] [--remote <name>]`. First run `npx specdojo push-range` with the same arguments to present the branch, the remote, and the range and number of commits, obtain approval for each push, and then run `guarded-push` with the SHA displayed in `Tip` given to `--expect`. `push-range` only displays the range and never pushes, so it runs without confirmation once the permission settings allow it. `guarded-push` is subject to confirmation even with `--dry-run`. If the tip of the branch, the destination, or the range changed after the approval, redo the display and the approval. Direct `git push` remains denied, and executors and reporters remain prohibited from pushing.

See `Push range of the interactive orchestrator` in the [[specdojo:git-branching-standard|Git Branching Standard]] for the range of branches that can be sent, and `guarded-push (push within a guarded range)` and `push-range (display of the range to send)` in the [[specdojo:command-reference-orchestrator|CLI Command Reference (Orchestrator)]] for the arguments and the details of the checks.

The current instruction body and the distributed settings of Claude Code, Codex, OpenCode, and Antigravity already support this entry point for both pushes of the project repository and pushes of a product repository with `--repo`. Only in an existing repository that continues to use settings from before this support, hand pushes over to the user until the instruction body and permission settings are updated with the approval of the user.

A task that another agent claimed and then stopped on can be returned with `exec release --by specdojo-orchestrator --force`. The CLI confirms that the runner process identified by the claim’s PID has ended, checks the run lock of the current project, and then releases it. When it is running or cannot be judged, follow the reason for the refusal and hand it off to `--force` by a human. Do not use the name of a person in `--by` as a substitute. Use `--reset-worktree` and `--all-blocked` only after obtaining the approval of the user, as before. See the [[specdojo:command-reference-exec|CLI Command Reference (exec)]] for constraints such as those on old claims without the information for the judgment.

## 5. Structure of the configuration files

This section is for maintainers of SpecDojo itself (specdojo-cli). The paths and commands are those of the specdojo-cli repository, and are not needed for operations in the user repository.

The authoritative source for the instruction body (system prompt) is consolidated in one file, and the settings of each agent CLI are thin wrappers that embed that body. Because the configuration formats of the environments are incompatible, a single native configuration file cannot be shared. In addition to the wrappers used in the repository and the provider templates of `config scaffold`, the body distributed for users to start agy directly is also generated from the same authoritative source. See `Configuration file structure` in the [[sysd-orchestrator-agent-settings|SpecDojo Orchestrator Agent Settings]] for the paths of the authoritative source and each wrapper.

To change the body, synchronize all environments by the following steps.

1. Edit the SSOT, `.agents/specdojo-orchestrator.agent.md`.
2. Run `npm run orchestrator:sync` to generate the body into the wrappers for each environment and the distribution templates.
3. Run `npm run lint:orchestrator-sync`, and confirm that all synchronization targets match the SSOT byte for byte.

The same `npm run orchestrator:sync` also copies the whole files of the authoritative skills `.agents/skills/<name>/` and the Claude Code wrappers `.claude/skills/<name>/` to the distribution originals in `templates/agent-skills/` and `templates/claude/skills/`. What to copy is not written in a list but is decided by scanning both locations for directories that begin with `specdojo-`, so to add a skill you only need to place the authoritative source and the wrapper as a pair. Skills that do not begin with `specdojo-` (e.g. the `prj-0001-` skills used only in prj-0001) are not distributed. Do not correct the distribution originals by hand. `npm run lint:orchestrator-sync` detects the following.

- Missing copies, and discrepancies from the authoritative source
- Copies of skills that have disappeared from the authoritative source (`orchestrator:sync` removes them from the distribution originals)
- Skills that have only one of the authoritative source and the wrapper
- Lines in the body that call a skill without both the name of the skill and the path of its authoritative source (`.agents/skills/<name>/SKILL.md`), or that call a skill that is not distributed or has no authoritative source

Write the `description` of a skill in English as well, after the Japanese, so that the skill is chosen whichever language the user speaks. Keep the two together within 1024 characters (the limit in the Agent Skills specification), and use the same text in the authoritative source and the wrapper.

Write the sentence in the body that calls a skill in the form “Follow the skill `<name>` (`.agents/skills/<name>/SKILL.md`)”. Even in an environment where skills do not appear through the native mechanism (such as when they do not appear in the native list), the same steps can be referred to by reading the path. `tools/validate-orchestrator-sync.mjs` is the authoritative source for the implementation of the synchronization and the checks. The pre-commit hook runs `npm run orchestrator:sync` when the target files change, and automatically fills in anything in the body that was not reflected. Change models, permissions, and providers not in the body but in the frontmatter / TOML of each wrapper.
