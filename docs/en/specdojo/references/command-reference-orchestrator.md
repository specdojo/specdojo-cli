---
specdojo:
  id: specdojo:command-reference-orchestrator
  type: reference
  status: draft
  part_of:
    - specdojo:command-reference
  translated_from:
    locale: ja
    source_hash: 9ed23dc3e806c8a3120c8cdba3d744bba4cbe73e89c284c1a79f0842abe879ff
    date: "2027-01-02"
---

# CLI Command Reference (Orchestrator)

This document describes the uses, typical examples, and main options of `orchestrator`, `coordinator`, `git`, `guarded-push`, `push-range`, and `wait-checks`.

**Scope**

- The commands `orchestrator`, `coordinator`, `git`, `guarded-push`, `push-range`, and `wait-checks`

**What you can look up here**

- The use and execution examples of each command, the main options, the exit codes, and the fields of the status file and the output

**Where to find details**

- See the [[specdojo:command-reference|CLI Command Reference]] for the common options, the stability categories, and where the other commands are described.
- See the guides listed in “Related guides” for operational decisions and procedures.

## 1. orchestrator

### 1.1. orchestrator launch

`orchestrator launch` starts the interactive orchestrator, adding the product repositories declared in `repos` of the target project to what the provider CLI is permitted to access. The `orch:*` npm scripts that `config scaffold` adds use this entry point, so the absolute paths at the time of scaffolding are not written to `package.json`.

```bash
specdojo orchestrator launch --provider claude --project prj-0001 -- \
  --agent specdojo-orchestrator --model sonnet
```

The target project is resolved in the order of `--project`, `SPECDOJO_PROJECT`, the name of the current branch, `current_project`, and the first entry in `projects`. When `projects` is empty, as it is right after the interactive `init`, the orchestrator starts without a project, and you can create the first project in the conversation. If you specify a project that is not in the settings, it does not start. The arguments after `--` are passed to the provider CLI as they are. When there is no `repos`, `external_projects`, or `references`, the command and arguments passed to the provider CLI are the same as before.

`--prompt-file <path>` passes a file of instructions to codex and antigravity as the first instruction. On Linux and macOS, the body is passed. On Windows, line breaks cannot be passed in an argument, so one line that asks the CLI to read and follow the file is passed. A relative path is read from the launch location. When it is given to another provider (one whose instructions are chosen with `--agent`), or when the file cannot be read, the orchestrator does not start.

```bash
specdojo orchestrator launch --provider codex \
  --prompt-file .specdojo/codex/orchestrator.md -- -m gpt-6.1-sol
```

By default, one line that asks for a greeting is passed at startup. Without waiting for input from the user, the orchestrator checks the state of the project with reading only, then gives a short greeting and suggests one next step. The line begins with `[specdojo]` and says in its text that the user did not write it and that it must not be treated as an approval or an instruction. Its language follows `output_locale`.

The line also contains the local date, weekday, and time at startup, and the time of day. It asks for a greeting that fits the time, and for a greeting that does not depend on the time when the time is unknown or in doubt. The time zone is `run.register_date_timezone` of the target project. The time zone of the environment is used when the setting is missing or is not a usable name, or when there is no project.

| Time of day | Time          |
| ----------- | ------------- |
| morning     | 05:00 - 10:59 |
| daytime     | 11:00 - 16:59 |
| evening     | 17:00 - 18:59 |
| night       | 19:00 - 04:59 |

| provider                 | How it is passed    |
| ------------------------ | ------------------- |
| `claude`, `codex`        | Positional argument |
| `antigravity`, `copilot` | `-i`                |
| `opencode`               | `--prompt`          |

The greeting instruction is placed before the other arguments, so that an option that takes any number of values (such as `--disallowedTools` of claude) does not take it in. With `--prompt-file`, the first instruction is not split in two: the greeting instruction follows the body. It is not passed in the following cases.

- When `--no-greeting` is given.
- When the user passes a first instruction after `--` (a positional argument, `-i`, `--prompt`, `-p`, and so on).
- When an argument that continues a previous conversation is after `--` (`--continue`, `--resume`, `resume` of codex, and so on).

An argument that follows an option after `--` that is not known to take a value is regarded as an instruction from the user, and the greeting instruction is not passed.

On Windows, the `.exe` or the npm shim (such as `claude.cmd`) of the provider CLI is found in `PATH` and started. A shim goes through `cmd.exe`, so arguments that contain line breaks cannot be passed after `--`.

When the command of the provider CLI is not found on Linux or macOS, the launcher shows the command for installing it, the login step, and how to check with `specdojo doctor`, and ends with exit code 1.

While the provider CLI is running, the launcher ignores `SIGINT` and `SIGQUIT` and waits for the child process to end. Ctrl-C in the terminal reaches the provider CLI directly, so a CLI that treats it as canceling the input does not end up terminating only the launcher. `SIGTERM` and `SIGHUP` are forwarded to the child process, and after the child ends, the launcher returns the same exit code. When the child was ended by a signal, it returns `128 + signal number`.

For Claude Code, Codex, and GitHub Copilot, the same additional root arguments as in exec are passed. For OpenCode, `permission.external_directory` of the selected agent is injected into `OPENCODE_CONFIG_CONTENT` at startup, so that all external directories are refused and only the declared repositories are permitted. The existing `permission.edit` does not match external paths, so the edit permission for the same declared roots is injected as paths relative to the launch location (e.g. `../<repo>/**`). The other items of an existing inline config are kept. A repository that is not declared is not permitted with any provider.

`references` (v0.10.0 and later) are read-only references. For Claude Code, Copilot, and OpenCode, rules that refuse editing files in the references are added. Codex uses the external reading of `workspace-write`, and the references are not passed to `--add-dir`. They are not additionally exposed to the executor and reviewer of exec. See “Keys of `references`” in the [[specdojo:specdojo-config-reference|Configuration Reference]] for path validation and the constraints on permissions.

### 1.2. orchestrator attach

`orchestrator attach` starts the provider CLI with the same assembly as `orchestrator launch` (resolving the target project, permitting the declared repositories, and the arguments after `--`), and changes only the way it is started, to a PTY (`node-pty`). Every `--interval` (default `30s`), it counts the changes in the register with the same component as `register changes`, combines the changes during `--coalesce` (default `60s`) into one, and injects one fixed line that begins with `[specdojo]` only while the TUI is waiting for input. The text contains only the counts, the labels, and the command for checking; the titles, bodies, and actors of the items are not included. It does not advance the cursor; what advances it is the `register changes` that is run to read the content after the notification. With `--no-notify`, neither the notifications nor the resume signal described later is injected, nothing is fetched from the remote, and the TUI is only wrapped in a PTY. When `projects` is empty, it starts after reporting on standard error that the register is not watched. Start it again after you create the first project to begin watching.

```bash
specdojo orchestrator attach --provider claude --project prj-0001 -- \
  --agent specdojo-orchestrator
```

The greeting instruction at startup and `--no-greeting` are the same as in `orchestrator launch`.

Choose the range to notify with `--notify <requests|all>`.

| Value      | Changes notified                                                                                                                                                           | Default when omitted for                                     |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `requests` | Only requests (items newly listed in the register inbox, and items filed by other people). They are distinguished in the same way as in `register changes --only requests` | A normal project                                             |
| `all`      | All changes counted by `register changes`                                                                                                                                  | A coordinator project (a project with `coordinator.manages`) |

With `requests`, nothing is injected when there are only changes that are not requests (such as your own recording, and starts and completions by other people), and `--coalesce` is also counted from when a request is found. When another value is passed, or when both `--no-notify` and `--notify` are passed, it stops with exit code 1 without starting the TUI.

So that filings by other people are noticed, the dedicated branch that carries the register (`sync`, or `register_sync` for compatibility) is fetched from the remote at startup and every `--fetch-interval` (default `5m`; `0` means do not fetch). For a coordinator project, the dedicated branch of each managed project is fetched. For a project in which `sync` is disabled, nothing is fetched.

- Only the remote-tracking refs are updated. The working tree, the local branches, and `FETCH_HEAD` are not changed. When this overlaps with recording or merging, the refs are advanced after waiting for that to end.
- It prompts for authentication input neither on the terminal nor in an input window (the program of `GIT_ASKPASS`, `core.askPass`, or `SSH_ASKPASS`). The limit for one fetch is 60 seconds. For a remote that needs authentication, prepare a method that needs no input, such as a credential helper or ssh-agent.
- Even when a fetch fails, the TUI and the notifications are not stopped, and checking continues with what is available locally. The guidance is output to stderr only once during consecutive failures.

Every `--interval`, the child process of the watch compares the version in `package.json` at the same path of the package from which attach itself was loaded, and the build time, with those at the previous detection (at startup for the first time). It does not look for another install in `node_modules` of the working tree or in `PATH`. It also detects that `dist` was rebuilt with the same version number, and restarts the watch with the new version. The relay and the conversation continue, and the read cursor and the record of what was already notified are kept. When a file cannot be read in the middle of an installation or a build, it is checked again at the next interval. An update of the same build is not notified twice, and when updates continue before the TUI waits for input, they are combined into one notification like the following, which covers from the first version to the latest.

```text
[specdojo] specdojo 0.18.0 → 0.19.0 (a new build if the version is the same). The watch has been updated. The agent instructions stay old until you start a new conversation.
```

By default, the agent is not restarted. Only when `--restart-on-update` is specified, the agent is ended after it has been confirmed twice in a row that it is waiting for input, and is started again with the same arguments plus `--continue`. The conversation continues, so the greeting instruction is not passed again. The notification is delivered when the restarted agent is waiting for input. This option supports Claude and OpenCode; with other providers, the command stops with exit code 1 before starting. The agent is not restarted while it is processing, while the user is typing, or during an approval confirmation. While `↓ to manage` is shown on the bottom line of Claude (while shells or agents are running in the background), the restart and the update notification also wait so as not to stop them, and only the notifications of the register are injected. With `--no-notify`, on an unsupported screen, and in an environment where a PTY cannot be used, neither the watch for updates nor the restart is performed.

For `claude`, the display of the usage limit and the time of the reset are read from the screen, and notifications are stopped during the limit. Only when the TUI is still stopped waiting for input 2 minutes after the reset, the following line is injected once. The changes that accumulated during the limit are then conveyed in one notification.

```text
[specdojo] The usage limit has reset. Continue the work that is already approved.
```

Claude Code has a standard automatic continuation that continues by itself after the reset (<https://code.claude.com/docs/en/interactive-mode.md#wait-for-a-usage-limit-to-reset>), and that takes priority. The signal is a backup for when the standard automatic continuation did not work, for example because the reset was more than 24 hours ahead or the PC was asleep. The signal is not injected in the following cases.

- The work has already resumed, or a display that the standard automatic continuation is waiting is shown.
- The user is typing, or there is an unfinished input. An approval confirmation or a selection screen (including the selection menu that opens at a limit) is shown.
- The time of the reset cannot be read. In this case, notifications are also stopped until the user operates the TUI or the display of the limit disappears.
- A display that the user canceled the standard automatic continuation is shown.
- The signal has been injected 3 times without any input from the user. The count starts again when the user types something.

To stop only the signal, add `--no-resume-after-limit`. Stopping the notifications during the limit remains in effect.

For a project that uses messages with the coordinator (`orchestrator message`), the message inbox is checked every 5 seconds, separately from the register. When there are unread messages, the following line is injected while the TUI is waiting for input. The text contains only the counts and the command for reading; the body, the sender, and the target items of the messages are not included.

```text
[specdojo] 2 messages (1 to answer). To read: specdojo orchestrator message read --project prj-0001
```

- The count covers only the messages that this line notifies. Messages that arrive one after another are gathered for 5 seconds.
- Each message is notified once, and once more if it is still unread after 30 minutes. When attach is started again, the unread messages are notified again.
- When a question that you sent passes its deadline without an answer, the line `[specdojo] 1 message expired without an answer. …` is injected once. Questions that expired before attach started are not notified; they appear in the counts of `orchestrator brief`.
- The conditions for injecting are the same as for the notifications of the register. When several are waiting, they are injected one at a time, in this order: the resume signal, the version update, messages, and the register. Messages are notified even when the check of the register is slow or has failed.
- When the message inbox cannot be read, this is reported on stderr once, and the check is repeated every 5 seconds.
- Whether messages are used is decided at startup. After you change `coordinator.messages.enabled`, start attach again.
- Nothing is injected with `--no-notify` or for a provider without a screen pattern. Check with `orchestrator brief`.

While notifications are enabled, the state of the watch and the reason for waiting to inject are written to `specdojo/orchestrator-attach/<project-id>.json` in the Git common directory (`git rev-parse --git-common-dir`). The file is rewritten at the end of each check by the watch, when the reason changes, when something is injected, and every 30 seconds, and it is deleted when attach ends. When notifications do not arrive, read this file to check the reason.

| Field                      | Content                                                                                                                                                                                                                        |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pid`, `provider`          | The process of attach and the provider                                                                                                                                                                                         |
| `pattern_verified_version` | The version of the provider in which the patterns for recognizing the wait for input were confirmed. If it differs from the version of the running provider, the wait for input may not be recognized                          |
| `updated_at`               | The time of the last write. If it is more than 30 seconds old, attach has stopped                                                                                                                                              |
| `watch`                    | The state of the watch (`running` or `stopped`), the time of the last check (`last_check_at`), and the reason it stopped (`error`)                                                                                             |
| `messages`                 | The check of the message inbox, with the same content as `watch`. It becomes `stopped` on a failure and returns to `running` when the inbox can be read again. Absent for a project that does not use messages                 |
| `waiting`                  | What is waiting to be injected (`kind`: `notice`, `update`, `message`, or `resume`), the time the wait started (`since`), and the current reason (`reason`) and when it started (`reason_since`). `null` if nothing is waiting |
| `waiting.screen`           | The last lines of the screen used for the recognition when the reason is `output`, `busy`, `confirm`, or `unknown`. `null` for other reasons                                                                                   |
| `last_injected_at`         | The time of the last injection                                                                                                                                                                                                 |
| `usage_limit`              | The record of the usage limit last found with `claude`. It is kept until the next limit even after the limit is lifted. `null` if there is none yet                                                                            |
| `unread_limit_screens`     | With `claude`, the screens that had wording like a limit but could not be read as a limit. Up to the latest 10                                                                                                                 |

`waiting.reason` is one of the following.

| `reason`        | Meaning                                                                                                                                              |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `typing`        | 5 seconds have not passed since the last key input                                                                                                   |
| `input-pending` | Characters typed in the input field remain unsent                                                                                                    |
| `output`        | The output of the TUI has not been stopped for 2 seconds                                                                                             |
| `busy`          | The screen matches the pattern for processing                                                                                                        |
| `confirm`       | The screen matches the pattern for an approval confirmation                                                                                          |
| `unknown`       | The screen does not match the pattern for waiting for input. Compare `waiting.screen` with the pattern to check whether the pattern fits the version |
| `limit`         | The usage limit is in effect, and notifications are stopped                                                                                          |
| `background`    | The restart of `--restart-on-update` is waiting for the shells or agents in the background to end                                                    |

When the resume signal was not injected, read `usage_limit` and `unread_limit_screens` before ending attach.

| Field                                                  | Content                                                                                                                                                                                                                                                                                                                                                             |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `usage_limit.line`, `detected_at`                      | The line of the limit display, and the time it was found                                                                                                                                                                                                                                                                                                            |
| `usage_limit.reset_at`                                 | The time of the reset that was read. `null` if it could not be read                                                                                                                                                                                                                                                                                                 |
| `usage_limit.not_resumed`                              | The reason the signal was not injected (`reason`), and the first and last times it was judged so (`first_at` and `last_at`). One entry per reason, with the latest at the end                                                                                                                                                                                       |
| `usage_limit.resumed_at`                               | The time the signal was injected. `null` if it was not injected                                                                                                                                                                                                                                                                                                     |
| `usage_limit.ended_at`, `ended_by`                     | The time the limit stopped being counted, and what triggered it: `resumed` (the signal was injected), `running` (the TUI started moving without the signal), `notice-gone` (the display disappeared), `user-input` (the user typed something while the time could not be read), or `not-resumable` (`cancelled`, `disabled`, or `max-resumes` even after the reset) |
| `unread_limit_screens[].screen`                        | The last lines of the screen (12 lines, up to 160 characters per line). The content of the input field is removed, and nothing is kept while there is an unfinished input. Screens in which a limit was only mentioned in the text of the conversation are also included                                                                                            |
| `unread_limit_screens[].first_seen_at`, `last_seen_at` | The first and last times the same wording was seen                                                                                                                                                                                                                                                                                                                  |

`reason` in `usage_limit.not_resumed` is one of the following. When the screen was not waiting for input after 2 minutes had passed since the reset, the values from `typing` to `unknown`, the same as in `waiting.reason`, are also used.

| `reason`           | Meaning                                                                                                                                          |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `before-reset`     | Waiting for the time of the reset and the margin of 2 minutes                                                                                    |
| `reset-beyond-24h` | The reset is more than 24 hours ahead, and it is being waited for                                                                                |
| `reset-unreadable` | The time of the reset cannot be read                                                                                                             |
| `auto-continue`    | The standard automatic continuation is waiting                                                                                                   |
| `cancelled`        | The user canceled the standard automatic continuation                                                                                            |
| `disabled`         | `--no-resume-after-limit` is specified                                                                                                           |
| `max-resumes`      | The signal has been injected 3 times without any input from the user                                                                             |
| `prompt-hidden`    | After the reset, the input field is not visible because of a selection screen or the like                                                        |
| `old-notice`       | It is regarded as an old display that remains in a conversation resumed with `--resume`, and is not counted as a limit (`ended_at` stays `null`) |

The wait for input is recognized by three conditions: the user is not typing, the output is quiet, and the screen is waiting for input. The providers that have screen patterns are `claude`, `codex`, and `opencode`. The patterns for the approval confirmations of `codex` and `opencode` are provisional and have not been confirmed on a real terminal. In these two, it cannot be guaranteed that a notification does not enter in the middle of an approval confirmation. When you want to avoid that, start with `--no-notify`.

For a provider without patterns (`antigravity` and `copilot`), the TUI is started wrapped in a PTY but nothing is injected, and one line is output to stderr at startup. When `node-pty` cannot be loaded, and when standard input and output are not a terminal, the reason (and also how to fix it when `node-pty` cannot be loaded) is output to stderr, and the start is switched to the same one as `orchestrator launch`. The handling of the terminal size (`SIGWINCH`), `SIGTERM`, `SIGHUP`, and the exit code is the same as in `orchestrator launch`. Even when the watch fails, the TUI is not stopped; one line is output to stderr, and only the notifications are stopped. See “Notification of register changes” in the [[specdojo:coordinator-orchestrator-guide|Coordinator Orchestrator Design Guide]] for the design.

### 1.3. orchestrator night

`orchestrator night` executes, as the night queue, only the `open` todos and issues that have `autopilot: approved`.

```bash
specdojo orchestrator night --project prj-0001 \
  --max-items 10 --parallel 2 --max-consecutive-failures 2 \
  --on-rate-limit fallback --fallback-executor-by codex-executor
```

Each wave requires a worktree and post-review; items that succeed are closed, and items that are not completed are set to `waiting`. `--max-items` is the number of items in one night, `--parallel` is the number run at the same time in a wave, and `--max-consecutive-failures` is the threshold for stopping the next wave. With `--on-rate-limit fallback`, specifying a fallback executor is required. When a morning report that includes failures was saved, exit code 2, which represents partial success, is returned; when the command itself fails, 1 is returned.

### 1.4. orchestrator integration-tests

`orchestrator integration-tests` runs all the integration tests (`npm run test:integration`) with fixed arguments, and leaves the results in one morning report document in `execution/reports/nightly-integration-tests/`. `test-integration` of the parent validation runs only the tests related to the changed files, so running all of them once every night covers what that misses. The report has the numbers of successes and failures, and a table with the file, name, and summary of the message of each failed test. When the JSON report of Vitest cannot be read, the end of the output is kept. It returns exit code 0 when all tests succeed, and 1 on a failure or an error. With `--repo <name>`, all the tests are run in that repository, declared in `projects.<id>.repos`, and the target repository is written in the morning report. The location of the report remains on the project side. A name that is not declared is an error.

```bash
specdojo orchestrator integration-tests --project prj-0001
# Run the tests of the product itself, which is kept separate from the project repository
specdojo orchestrator integration-tests --project prj-0001 --repo cli
```

To run `orchestrator integration-tests` regularly, define a Job that calls this command in `task.steps`, and start it from a routine. There is no routine action that can run an arbitrary shell command. See the [[specdojo:job-definition-standard|Job Definition Standard]] for the limit on waiting for the lock (`task.lock_wait_seconds`), and the [[specdojo:routine-operation-guide|routine Operation Guide]] for how to write a routine.

Even when it is started inside a Job worktree, the worktrees of the child runs are created in the same place as when it is started from the main working tree. The plans, results, and execution records of the children are integrated into the branch of the Job. The internal marker for restarting in the worktree of the Job, and the repository-specific environment variables of Git, are not inherited by the processing of the children. See the [[specdojo:exec-worktree-guide|exec worktree Operation Guide]] for how to specify the location.

### 1.5. orchestrator watch-scan

`orchestrator watch-scan` finds what has stopped, classifies it by the kind of reason, and leaves it in the records of the watch events and in the morning report. Only for the kinds for which a remedy is selected in `watch.remedies` of exec-defaults (usage limits, timeouts due to load, and synchronization of the integration destination), it starts one detached resume command. By default it takes no action, and it does not commit. Follow “Watching for stopped runs” in the [[specdojo:exec-watch-guide|Execution Watch Guide]] for what is watched, the classification, the fields of the records, and the form of the report; “Applying remedies to stopped runs” in the same guide for the remedies; and “Coexisting with an orchestrator that stays running” for how to recognize what is excluded from the watch, and for pausing and resuming. For what is excluded from the watch, neither recording nor a remedy is performed. The watch does not take the execution lock of exec, so it works without waiting for a running run. While another run holds the execution lock, the remedy is put off until the next round.

When `watch.diagnosis.by` is set, one diagnosis agent is started for a stop that needs a decision; the playbook and the reason are passed to it, and its proposal is copied to the morning report. By default it is not started. There are limits on the number of times and the duration, and even when it fails, the watch and the report continue. See “Diagnosing stops that need a decision” in the [[specdojo:exec-config-guide|exec Configuration Guide]] for preparing the permissions and the settings, and “Diagnosis proposals for stops that need a decision” in the [[specdojo:exec-watch-guide|Execution Watch Guide]] for the records.

The morning report, the text of the watch records, and the names of the kinds on the screen are written in the language selected with `output_locale` in the settings ([[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]]). The field names and the form of the values in the records are the same with any setting.

```bash
specdojo orchestrator watch-scan --project prj-0001
specdojo orchestrator watch-scan --project prj-0001 --stale-after 3h --dry-run
```

| Option                     | Content                                                                                                                                                                                                       |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--stale-after <duration>` | When there is no execution lock, `doing`, `in-progress`, and `running` whose last update is older than this are regarded as interrupted. `<positive integer><m\|h\|d>`. The default is `2h`                   |
| `--if-busy <policy>`       | What to do when another run holds the execution lock. `scan` (default) continues reading and recording; `skip` does nothing, outputs `[watch-scan] skipped: exec busy`, and leaves the work to the next round |
| `--exec-defaults <path>`   | The exec-defaults from which the remedy settings are read. The default is `.specdojo/exec-defaults.yaml`                                                                                                      |
| `--no-remedy`              | Does not start the predefined remedies even when they are set. The diagnosis is controlled separately                                                                                                         |
| `--no-diagnosis`           | Does not start the diagnosis agent even when `watch.diagnosis.by` is set. Past diagnosis proposals are carried over to the report                                                                             |
| `--dry-run`                | Writes neither the records nor the report and starts neither a remedy nor the diagnosis agent; only displays the lines to add, the remedies to start, and the counts                                          |

Records that could not be read are left as warnings on standard error and in the report, and the watch of the other targets continues. It returns exit code 0 on success, and 1 when the command itself fails. While the watch is paused, and when another run holds the lock with `--if-busy skip`, it ends without recording or a remedy. In both cases, when it was started from a routine, it returns exit code 75, and the routine runs a busy round again in the next round.

### 1.6. orchestrator watch-pause / watch-resume / watch-status

`orchestrator watch-pause` and `orchestrator watch-resume` pause and resume the watch for the whole project, or for each target specified with `--id`. Pausing an individual target is the marker for “excluded from the watch” that is set by hand. The markers are placed in `execution/watch/watch-control.json`, and the pausing and resuming are left in the watch records as `paused` and `resumed` lines. Pausing a target that is already paused, or resuming a target that is not paused, does nothing. `orchestrator watch-status` displays whether the whole watch is paused and the markers for what is excluded.

```bash
specdojo orchestrator watch-pause --project prj-0001 --reason "Integrate the feature"
specdojo orchestrator watch-pause --project prj-0001 --id PJR-XXXX --reason "Correct the kata menu by hand"
specdojo orchestrator watch-resume --project prj-0001 --id PJR-XXXX
specdojo orchestrator watch-status --project prj-0001
```

| Option            | Content                                                                                                                         |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `--id <ids>`      | The IDs of the target tasks, register items, and queues (repeated, or separated by `,`). When omitted, the whole watch          |
| `--by <actor>`    | The actor that pauses or resumes. A person or agent in the rosters, or a reserved actor. The default is `specdojo-orchestrator` |
| `--reason <text>` | The reason. It is left in the marker and the records                                                                            |

### 1.7. orchestrator brief

`orchestrator brief` returns the stage of the project, the cautions, and the recommended next step, which the orchestrator reads at startup. It only reads the settings, the integration branch, the register, handoffs, the register inbox, migration notices, the distributed copies, the local settings, and the messages with the coordinator; it does not change files, branches, or the cursor of `register changes`. Even when the settings cannot be read (for example, because the removed `register_sync` remains), it does not stop; it returns stage 0 and a caution about the error, and ends with exit code 0. The target project is determined in the order of `--project`, `SPECDOJO_PROJECT`, the name of the current branch, `current_project` in the settings, and the first project in the settings.

```bash
specdojo orchestrator brief --project prj-0001
specdojo orchestrator brief --project prj-0001 --format json
```

| Option                  | Content                                                             |
| ----------------------- | ------------------------------------------------------------------- |
| `--project <id>`        | The target project                                                  |
| `--format <text\|json>` | The output format. The default is `text` (lines for people to read) |

Of the `orchestrator` commands, the permission templates for the orchestrator and the coordinator allow only this one without confirmation (GitHub Copilot has no permission settings file, so it follows the confirmation of its CLI). In a repository that already has the settings, take in the difference with `npx specdojo update --files-only`.

There are the following four stages, and the first one that applies, from the top, is returned.

| Number | `key`            | Condition                                                                                                                                                  | Next step                                                                                                                                                                                                                            |
| ------ | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 0      | `unconfigured`   | There is no settings file, `projects` is empty, the settings cannot be read, or the specified project is not in the settings                               | Such as `init` (asks for the ID and name of the project), `doctor` (when the settings cannot be read), and `project list`                                                                                                            |
| 1      | `no-branch`      | The integration branch of the target project (`integration_branch`, default `project/<id>/develop`) exists neither locally nor as a remote-tracking branch | `git switch -c <integration branch>` (branched from `main` when the local `main` contains the current commit, otherwise from the current commit). If there is no commit yet, the first commit, which the user makes, comes before it |
| 2      | `empty-register` | The register has no items (including when there is no `project_register_path` or no register directory)                                                    | `register scaffold`. If the register has already been created, the preparation of `sync` below, and `register add` for the first item once it is done                                                                                |
| 3      | `operating`      | None of the above applies                                                                                                                                  | The command of the first caution. If there are no cautions, `register changes`                                                                                                                                                       |

The next steps in stages 0 and 1 are chosen so that `main` holds only the settings and the foundation, without the project documents.

- When `projects` is empty in stage 0, `project add` adds only the settings. When the current branch is `develop`, `develop` itself is used as the integration branch, so `config init --project`, which also creates the documents, is shown instead.
- When `main` has no commit yet in stage 1 and the `base_path` of a project in the settings exists in the working tree, the first commit is shown with `git add . ":(exclude)<base_path>"`. The excluded documents are committed later on the integration branch. When there is no `base_path`, or `integration_branch` is `main`, it stays `git add .`.

For a project with `sync` enabled, the stage is 3 even without items in the working tree when the dedicated branch of the register (local or remote-tracking) has items. The register is therefore not judged empty before the filed items are taken in with `register branch-merge`. When the dedicated branch does not exist or cannot be read, the stage is judged only from the items in the working tree. The cautions `open-handoff`, `inbox`, `review`, and `waiting` count only the items that have been taken in.

In stage 2, once the register has been created, the preparation of `sync` is shown before the first filing. It is judged without communicating with the remote, only from the settings, the registered remotes, and the local and remote-tracking branches. For a project in stage 3, nothing is shown even if there is no `sync` setting.

| State of `sync`                                                                                    | Next step                                                                                                                                                 |
| -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `enabled` is not in the settings (not decided yet)                                                 | Decide whether to prepare a remote and use `sync`. The command is `git remote add origin <url>` if there is no remote at all, and `config show` otherwise |
| `enabled` is `true`, and the remote in `remote` is not registered                                  | `git remote add <remote> <url>`                                                                                                                           |
| `enabled` is `true`, and the dedicated branch of the register is neither local nor remote-tracking | `register branch-push`                                                                                                                                    |
| `enabled` is `true` and the preparation is done, or `enabled` is `false` (local only)              | `register add` for the first item                                                                                                                         |

When the settings declare a coordinator (`coordinator`), the projects that are not ready yet are counted in the caution `project-setup`. When the target is the coordinator, it covers the coordinator and all managed projects in the same settings; when the target is a managed project, it covers only that project. In stages 1 and 2, the first one that applies in the following table is returned instead of the steps above. The output for a project that has no relation to a coordinator does not change.

| What is missing                                                                                                                      | Next step                                                                                                                                                                                                              |
| ------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| There is no integration branch, and the settings of the project are not in `main`                                                    | In the first setup, `git add` and `git commit` with which the user commits to `main` without the project documents. During operation, guidance to commit on a branch cut from `main` and merge it, and `git diff main` |
| The integration branch of a coordinator that runs in the repository itself does not exist, or is not checked out in any working tree | `git switch` (with `-c`, created from `main`, if it does not exist)                                                                                                                                                    |
| There is no integration branch, or no human member roster or role definitions that are in the settings                               | `project prepare`                                                                                                                                                                                                      |
| The roster and the role definitions (for a coordinator, also the playbook and the Codex rules) are not committed                     | `git add` and `git commit` in that working tree                                                                                                                                                                        |
| `sync` is enabled, and the remote is not registered                                                                                  | `git remote add <remote> <url>`                                                                                                                                                                                        |
| `sync` is enabled, and the dedicated branch of the register is neither local nor remote-tracking                                     | `register branch-push`                                                                                                                                                                                                 |

Separately from the stage, the cautions are listed in the following order, each with one recommended command.

| `kind`                  | Condition                                                                                                                                                                                                                                      | Recommended command                                                                                                     |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `config-error`          | The settings (including the local settings) are stopped by validation                                                                                                                                                                          | `doctor`                                                                                                                |
| `missing-nickname`      | There is no `user.nickname` in the local settings                                                                                                                                                                                              | `config set-user --nickname <nickname>`                                                                                 |
| `project-setup`         | In settings that declare a coordinator, there are projects that are not ready yet (`title` in `items` is what is missing)                                                                                                                      | The first step that applies in the table above                                                                          |
| `open-handoff`          | There is an `open` handoff                                                                                                                                                                                                                     | `register close` of the first handoff (after reading it, close it as the actor that received it)                        |
| `messages`              | Among the messages with the coordinator, there are unread ones, ones awaiting your reply, or expired ones; or the message inbox cannot be read                                                                                                 | `orchestrator message read` if there are unread messages, otherwise `orchestrator message list`                         |
| `inbox`                 | There are untriaged items in the register inbox (judged in the same way as `generated/pjr-inbox.md`)                                                                                                                                           | `register build`                                                                                                        |
| `notice`                | There are migration notices that apply to the target project (one caution per notice)                                                                                                                                                          | `notice apply --dry-run`                                                                                                |
| `review`                | There are `review` items                                                                                                                                                                                                                       | The list file (`<project_register_path>/generated/pjr-index.md`)                                                        |
| `waiting`               | There are `waiting` items                                                                                                                                                                                                                      | `register build`                                                                                                        |
| `distributed-files`     | The distributed copies differ from the originals of the installed version, or newly distributed files are missing (judged in the same way as `distributed files` of `doctor`; removed files and files recorded as left absent are not counted) | `update --files-only` (`--apply-unmodified` if there are copies that have not been modified or newly distributed files) |
| `missing-repo`          | The `path` of a product repository declared in `repos` does not exist (one caution per repository)                                                                                                                                             | `config show`                                                                                                           |
| `missing-exec-settings` | The settings for running agents (`run.exec_defaults`, default `.specdojo/exec-defaults.yaml`, and `agent_members_path`) do not exist                                                                                                           | `init --exec --provider <name>`                                                                                         |

While the human member roster (`members_path`) does not exist yet, the saved value of `user.nickname` is used and `missing-nickname` is not raised. When the roster exists, the value is checked against the nicknames and aliases of the people.

For a project that uses messages with the coordinator (`orchestrator message`), the following counts are returned as `messages`, separately from the cautions and even when they are 0. For a project that has no relation to a coordinator, when `coordinator.messages.enabled` of the coordinator is not `true`, and when the repository of the coordinator is not visible, neither `messages` nor the caution is shown. Reading `brief` does not mark messages as read, and does not count toward the recipient state `recent` of `orchestrator message`.

| Key in `messages` | What it counts                                                                    |
| ----------------- | --------------------------------------------------------------------------------- |
| `unread`          | Messages to you that you have not read                                            |
| `awaiting_reply`  | Questions to you, before their deadline, to which you have not sent a final reply |
| `expired`         | Questions you sent that passed their deadline without a final reply               |

Once a thread is closed with `orchestrator message close`, its questions are not counted in `awaiting_reply` or `expired`. The expired questions in `orchestrator message list` also include questions to you.

`docs/specdojo/schemas/v1/orchestrator-brief.schema.yaml` is the authoritative source for the form of `--format json`. It has `version` (`1`), `project` (the target project; `null` if it is not determined), `stage` (`number`, `key`, and `label`), `messages` (only for a project that uses messages; the three counts in the table above), `cautions` (`kind`, `message`, and `command`; `count` for a caution with a number of items; `id` and `title` in `items` for a caution that points to items), and `next` (`source` is `stage` or `caution`; `kind` when it was selected from a caution; `message` and `command`).

```json
{
  "version": 1,
  "project": "prj-0001",
  "stage": { "number": 3, "key": "operating", "label": "operating" },
  "cautions": [
    {
      "kind": "open-handoff",
      "message": "1 open handoff(s) to read and close: PJR-XXXX",
      "command": "npx specdojo register close --project prj-0001 --id PJR-XXXX --by indie",
      "count": 1,
      "items": [{ "id": "PJR-XXXX", "title": "Orchestrator handoff" }]
    }
  ],
  "next": {
    "source": "caution",
    "kind": "open-handoff",
    "message": "1 open handoff(s) to read and close: PJR-XXXX",
    "command": "npx specdojo register close --project prj-0001 --id PJR-XXXX --by indie"
  }
}
```

### 1.8. orchestrator handoff

`orchestrator handoff` files the handoff for switching sessions or LLMs as a `handoff` ticket. The “In progress” section is assembled from the `exec queue` queues that are running (`running` and `pending`) and those that stopped after the previous handoff was filed (within the last 24 hours if there is no handoff), the running runs that hold the lock of exec run, and the register items that are `in-progress`, `review`, or `waiting`. For queues that stopped before that, only the count is shown in one line. The “Awaiting decisions” section contains references to the open `question` items and the `waiting` items. The “From and to”, “Valid approval scope”, and “Cautions” sections are left as `_TODO_`, so write them by hand after filing.

```bash
specdojo orchestrator handoff --project prj-0001 --dry-run
specdojo orchestrator handoff --project prj-0001 --by specdojo-orchestrator --commit
```

| Option                    | Content                                                                                                                         |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `--id <id>`               | The ID of the ticket. When omitted, the command assigns it. Specify it to use the ID shown by `--dry-run` for the actual filing |
| `--title <title>`         | The title. When omitted, `Orchestrator handoff (YYYY-MM-DD HH:MM UTC)`                                                          |
| `--topic <topic>`         | The topic part of the ticket file name. When omitted, `orchestrator-handoff-YYYYMMDD-HHMM` (UTC)                                |
| `--owner <owner>`         | The owner                                                                                                                       |
| `--priority <priority>`   | The priority. The default is `medium`                                                                                           |
| `--by <actor>`            | The actor recorded in the event                                                                                                 |
| `--reason <text>`         | The reason for the event                                                                                                        |
| `--dry-run`               | Displays the content of the ticket without writing                                                                              |
| `--commit`                | Files, regenerates, and commits within the register lifecycle slot, in the same way as `register add --commit`                  |
| `-m, --message <message>` | Overrides the commit message of `--commit` (can be repeated)                                                                    |

The filing is performed by passing the assembled sections to `register add --type handoff` with `--section` / `--section-file`, so the handling of the event, the generated views, and the commit is the same as in `register add`. The command determines the ID only once and passes it with `--id`, so with `--dry-run` too, the file names of the ticket and the event show the same ID. When there are other open handoffs (waiting to be received), their IDs and titles are shown on standard error before filing. After reading it, the receiving side runs `register close` with the actor that received it in `--by`.

When `output_locale` in the settings is `en`, the default title is `Orchestrator handoff (YYYY-MM-DD HH:MM UTC)`, and the content of the two assembled sections is also written in English. The ticket is also created from the English template. See the [[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]] for the range that becomes English in the other `orchestrator` commands.

### 1.9. orchestrator inbox-triage

`orchestrator inbox-triage` starts the agent of the receiving orchestrator non-interactively for the register inbox (the untriaged `open` items that came from other projects, judged in the same way as `generated/pjr-inbox.md`), and records only the triage. The agent is read-only; it receives a ticket on standard input, and returns a triage proposal on standard output as JSON in `<inbox-triage>`. From the proposal, the command records only the filing of questions and handoffs (up to 3 each, with `register add --from <item> --commit`) and the priority proposal (`register triage --commit`). A proposal that includes autopilot, a status transition, `priority`, a change to deliverables or `src`, the execution of a command, or an unknown operation is refused for that whole item. When a file in the working tree changes while the agent is running, nothing is recorded and the remaining items are also stopped. See “Triaging items that came from other projects (register inbox)” in the [[specdojo:register-operation-guide|Register Operation Guide]] for details of the judgment and the records.

```bash
specdojo orchestrator inbox-triage --project prj-0001 --dry-run
specdojo orchestrator inbox-triage --project prj-0001 --by <review-agent> --max-items 3
```

| Option                   | Content                                                                                                                                      |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `--by <nickname>`        | The agent that makes the triage proposals. Limited to a read-only agent in the roster (`mode: review`)                                       |
| `--max-items <n>`        | The limit on the number of items triaged in one run (1 to 20). The default is 3. The oldest in the inbox are selected first                  |
| `--timeout-seconds <n>`  | The time limit for one agent run (1 to 3600 seconds). The default is 600                                                                     |
| `--exec-defaults <path>` | The exec-defaults from which the agent command template (`command_template`) is read                                                         |
| `--dry-run`              | Only displays the items to triage this time, without starting the agent. With `--by`, the roster and the start of the agent are also checked |

It returns exit code 0 when all items were triaged, 2 when there are items that were refused or failed, and 1 when the command itself fails. Items that were refused or failed remain in the inbox. While another triage is running, it ends without doing anything. An example of the routine is `templates/routines/rtn-orchestrator-inbox-triage.yaml` in the distribution (`action.kind: specdojo`, default `enabled: false`).

### 1.10. orchestrator message

`orchestrator message` lets a coordinator and the orchestrators of the projects it manages (below, “managed projects”) exchange instructions, questions, and replies, whichever CLI they use. It is an experimental feature, and works only when `coordinator.messages.enabled` in the coordinator's settings is `true` (see the [[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]]). The recipient checks the counts with `orchestrator brief` at startup and between pieces of work, and reads with `message read`. When the recipient is waiting for input inside `orchestrator attach`, one line with the count of messages that arrived is injected into its screen.

A message is not an approval. The recipient may act only within what is already approved. The commands write only to the local message inbox; they write nothing to the register, Git commits, or runs, and no approval check looks at messages.

Testing on real screens is limited so far. A round trip between one coordinator and one managed project has been confirmed with Claude and Codex paired. The following two have not been confirmed yet:

- Receiving the on-screen notice of `orchestrator attach` on the real screens of Claude and OpenCode (confirmed on the Codex screen).
- Connecting two or more managed projects to one coordinator.

```bash
# Managed project: ask the coordinator (the recipient is always the coordinator)
specdojo orchestrator message ask --project prj-0001 --ref PJR-AAAA --body-file tmp/ask.md
# Coordinator: read, and reply on the basis of a decided item
specdojo orchestrator message read --project prj-0000
specdojo orchestrator message reply --project prj-0000 --id msg-7k2m9x4p-0001 \
  --basis prj-0001:PJR-BBBB --body-file tmp/reply.md
# Coordinator: say that the user has to decide
specdojo orchestrator message reply --project prj-0000 --id msg-7k2m9x4p-0001 --needs-user
# Coordinator: instruct a managed project
specdojo orchestrator message tell --project prj-0000 --to prj-0001 --body-file tmp/tell.md
```

| Command | What it does                                                                                                        | Options (besides `--project`)                                                                                                                       |
| ------- | ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tell`  | Sends an instruction or a notice that needs no reply                                                                | `--to <label>`, `--ref <id>`, `--body <text>` or `--body-file <path>`, `--expires <duration>` (default `24h`)                                       |
| `ask`   | Sends a question that needs a reply                                                                                 | Same as `tell` (the default of `--expires` is `30m`), plus `--thread <id>` (continue a thread) and `--leave` (send even if the recipient is absent) |
| `reply` | Replies to a question addressed to you                                                                              | `--id <messageId>` (required), `--basis <ref>`, `--needs-user`, `--body <text>` or `--body-file <path>` (optional with `--needs-user`)              |
| `read`  | Shows the unread messages addressed to you in the order they were sent, and marks them as read after the output     | `--id <messageId>` (show one message again)                                                                                                         |
| `list`  | Lists, without bodies, what is unread, waiting for your reply, not answered yet, expired, and at the question limit | None                                                                                                                                                |
| `close` | Closes a thread. Nothing can be added to a closed thread                                                            | `--thread <id>` and `--reason <text>` (both required)                                                                                               |
| `prune` | Removes threads that closed or expired more than 30 days ago. `read` also does this                                 | `--dry-run` (show them without removing)                                                                                                            |

**Recipients and items**

- Messages go only between the coordinator and a managed project. The coordinator must give a value of `coordinator.manages` in `--to`. The recipient of a managed project is always the coordinator in `coordinated_by.project`. Managed projects cannot send to each other.
- The sender is determined from the target project, and there is no option to name it. Both `manages` and `coordinated_by` must be declared.
- `--ref` is an item the message is about (`PJR-XXXX` or `<project>:PJR-XXXX`; repeatable). The message inbox keeps it under the coordinator's name for the project.
- A body can have up to 4,000 characters. Put the draft you pass to `--body-file` in `tmp/` of the sender's repository, do not commit it, and delete it after sending. `--expires` is `<positive integer><s|m|h|d>`, up to 30 days.

**Replies and limits**

- A `reply` from the coordinator needs exactly one of `--basis` and `--needs-user`. A managed project cannot use `--basis`.
- `--basis` (repeatable) is an item that is `decided` or `done`, or the path of a committed document (from the repository root; `<project>:<path>` for a document of a managed project). The status of the item and the existence of the document are checked in Git. Whether the basis supports the decision is not checked.
- A question accepts only one final reply. `--needs-user` is not a final reply; it can be used once per question, and extends the deadline to 24 hours from that point.
- A thread can hold up to 3 questions, counting both sides. The fourth is refused, and until the thread is closed, starting a new thread with a question about the same `--ref` is refused as well. Ask the user instead.
- A question cannot be replied to after its deadline. Expired messages can still be read, but are shown as not to be followed.

**State of the recipient**

The sending commands show the state of the recipient. `ask` does not send to an `absent` recipient unless `--leave` is given. `tell` and `reply` leave the message even when the recipient is `absent`.

| State      | Condition                                                                                                                                                |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `attached` | The status file of `orchestrator attach` was updated within 90 seconds, its check of the message inbox is running, and the provider has a screen pattern |
| `recent`   | `message read` or `message list` was used within 60 minutes                                                                                              |
| `absent`   | Neither                                                                                                                                                  |

**Reading**

- Each line of the body gets a quotation mark (`>` and a space), control characters and characters that change the text direction are removed, and the output says that a message is not an approval. The marks reduce misreading; they are not a boundary that prevents an agent from following the body.
- If a reply has a basis, a “Summary of the basis” appears before the body: the title, status, and conclusion of a register item, or the title (the H1 of a Markdown file) and path of a document. `specdojo` takes these values from Git in the repository of the basis at the time of reading; the sender did not write them. The same characters are removed as in the body, each value is put on one line, and the total per message is limited to 4,000 characters.
- When a basis cannot be read, or the status of an item has changed since the message was sent, this is shown for that basis. The body is shown in both cases. Whether a document was edited after the message was sent is not shown.
- Messages that are incomplete or broken, and messages written by a newer `specdojo`, stay unread with a warning.
- Where the message inbox cannot be written, the body is shown, followed by a warning that the messages could not be marked as read.

The message inbox is in `specdojo/messages/v1/<coordinator project-id>/` under the Git common directory of the coordinator's repository, shared by all its working trees. Only its owner can read and write it, but it is not protected from processes that run as the same user, and it does not authenticate the sender. It disappears when the repository is cloned again, so record decisions you will need later in the register. Do not write secrets in a body.

| Exit code | Meaning                                                                                                                                                              |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0         | Success. In a project that does not use messages (no declaration, or `coordinator.messages.enabled` is not `true`), `read`, `list`, and `prune` end with no messages |
| 1         | An error in the arguments, settings, recipient, or basis. This includes a reply to a question that already has a final reply, and an addition to a closed thread     |
| 3         | Not sent because of the question limit, an expired deadline, or an absent recipient                                                                                  |

There is no option yet to attach a record of the user's answer to a reply. In the executor and reporter environments, every one of these commands is refused.

## 2. coordinator

`coordinator` is the group of commands for a coordinator project, which handles several projects together. See the [[specdojo:coordinator-orchestrator-guide|Coordinator Orchestrator Design Guide]] for the design and the commands to be added.

### 2.1. coordinator collect

`coordinator collect` puts the items of the projects listed in `coordinator.manages` of the coordinator project into one list. Both projects in the same repository and projects in `external_projects` are read in the same form, not from the working tree but from Git refs (the integration branch and, for a project with `sync` enabled, the register branch, both local and remote-tracking). The list is not affected by unfinished changes in the working tree or by the state of the worktrees of other runs. See “Keys of `coordinator` and `coordinated_by`” in the [[specdojo:specdojo-config-reference|Configuration Reference]] for how to write the declaration.

```bash
specdojo coordinator collect --project prj-0000
specdojo coordinator collect --project prj-0000 --status open,waiting --format json
```

| Option                   | Content                                                                                                                                 |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| `--project <id>`         | The coordinator project that declares `coordinator.manages` (required)                                                                  |
| `--status <statuses>`    | The statuses of the items to output (separated by `,`). The default is `open,in-progress,waiting,review`. An unknown status is an error |
| `--format <table\|json>` | The output format. The default is `table`                                                                                               |

- The displayed ID (`ref`) is `<label>:PJR-XXXX`. `label` is the value written in `manages`: the project ID for the same repository, and the alias in `external_projects` for another repository. Even when two repositories have projects with the same ID, they are read as separate rows.
- When the same item exists in several refs, the one with the longer event record (the newer one) is used.
- Whether a dependency is blocking the item (`depends_on.blocked`) is judged in the same way as in `exec run --register`, and whether it is listed in the inbox (`inbox.listed`) in the same way as in `generated/pjr-inbox.md`.
- The JSON has `coordinator`, `collected_at`, `statuses`, `projects` (for each project, the refs that were read and their commits, or `unreadable` and the reason), and `rows`. The columns of each row in `rows` are as in “Output columns” in the design guide, and `autopilot.approval_ref` is the `approval_ref` of the update event that granted the current autopilot (`null` if there is none).
- For a project that cannot be read (such as when there is no repository, the project is not in the settings, or none of the refs to read exists), a row with `status: "unreadable"` and `reason` is output, a warning is also output to standard error, and reading the other projects continues.

When a value in `manages` is neither an ID in `projects` nor an alias in `external_projects`, or when two values resolve to the same `(project_id, repository)`, it reads nothing, outputs the reason, and stops with exit code 1. It returns 0 when everything could be read, and 2 when there was a project that could not be read.

### 2.2. coordinator plan

`coordinator plan` files the execution plan for one day as a decision of the coordinator project (`draft`), and records the approval by the user (`approve`). The filing and the approval call `register add` and `register close`, so the operations allowed for reserved names, the format of the ticket, and `--commit` are the same as in the register commands.

```bash
specdojo coordinator plan draft --project prj-0000 --date 2026-12-14 --input plan-input.yaml --dry-run
specdojo coordinator plan draft --project prj-0000 --date 2026-12-14 --input plan-input.yaml --commit
specdojo coordinator plan approve --project prj-0000 --id PJR-XXXX --by <person> --reason "Checked" --commit
```

In the YAML for `--input`, write the items selected by the coordinator in the order they are arranged.

```yaml
items:
  - ref: prj-0001:PJR-AAAA
    reason: The due date is near
```

| Command   | Options                                                                                                                                                                                                                                            |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `draft`   | `--project <id>`, `--date <YYYY-MM-DD>`, and `--input <file>` (required), `--epic <PJR-ID>` (the default is the open epic when there is only one), `--dry-run`, and `--commit`                                                                     |
| `approve` | `--project <id>`, `--id <PJR-ID of the plan>`, `--by <person>`, and `--reason <text>` (required), `--allow-owner-mismatch` (outputs no warning when a person without `PO` approves, and notes it in the event reason), `--dry-run`, and `--commit` |

`draft` behaves as follows.

- It files a decision with the title `Execution plan for <YYYY-MM-DD>`. `derived_from` is the epic of the coordinator, `due_on` is the date of the plan, and the actor of the filing is `coordinator-orchestrator`.
- In the “Decision” section, it writes a table whose columns are `Order`, `ref`, `repository`, `Reason`, and `Difficulty`. `repository` and `Difficulty` are the values from `coordinator collect`, and an item without a difficulty has `-`.
- In “Inputs”, it writes the time collect was run, and the refs read for each project and their commits.
- It refuses the following proposals with exit code 1, writing nothing and outputting all the reasons together: an item not in collect, an item that is not `open`, an item blocked by a dependency, an item that is neither a todo nor an issue, a duplicate of the same item, a proposal with 0 items or more items than the limit, a date that does not exist, and a case in which a plan for the same date (`open` or `decided`) already exists.
- The limit of a plan is the coordinator setting `coordinator.limits.daily_autopilot` (default 10). The number of concurrent items per project is not counted, and is left to the parallelism of the overnight run (`--parallel`).
- `--dry-run` performs the checks, outputs the content to be filed, and writes nothing.
- When `output_locale` in the settings is `en`, the title is `Execution plan for <YYYY-MM-DD>`, the columns of the table are `Order`, `ref`, `repository`, `Reason`, and `Difficulty`, and the text in “Inputs” is also written in English ([[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]]). The ticket is also created from the English template. `draft`, `approve`, `grant`, and `register update --approval-ref` read plans in either language regardless of the setting, and the digest does not change with the language of the table.

`approve` behaves as follows.

- `--by` must be a person in the roster of the project (`pm-members.yaml`). Reserved names such as `coordinator-orchestrator`, names not in the roster, and agents are refused with exit code 1.
- It normalizes the table in “Decision” (a string in which the whitespace of each cell is adjusted and each row is arranged in the order `Order`, `ref`, `repository`, `Reason`, `Difficulty`), calculates its sha256, puts `plan-digest=sha256:<hex>` at the beginning of `--reason`, and runs `register close` (`decided`). The value does not change when the column widths of the table are formatted, and changes when the values or the order of the rows are rewritten.
- A plan is valid until the end of the date in its title (0:00 on the next day in `run.register_date_timezone`). An expired plan and a plan that is not `open` (including one already approved) are refused. To withdraw an approval, reopen the plan with `register reopen`.

The grant after the approval (`coordinator grant`) and `register update --approval-ref` on the receiving side read `plan-digest=sha256:<hex>` in the same format from `--reason`, recalculate the table, and confirm that they match.

### 2.3. coordinator grant

For each item in an approved plan, `coordinator grant` delegates `register update --autopilot approved --approval-ref <coordinator>:<PJR-ID of the plan> --by coordinator-orchestrator --commit`, one item at a time, to the project that has the item. It does not start an agent.

```bash
specdojo coordinator grant --project prj-0000 --plan PJR-XXXX --dry-run
specdojo coordinator grant --project prj-0000 --plan PJR-XXXX
```

| Option           | Content                                                                                                     |
| ---------------- | ----------------------------------------------------------------------------------------------------------- |
| `--project <id>` | The coordinator project (required)                                                                          |
| `--plan <id>`    | The PJR-ID of the decision of the approved plan (required)                                                  |
| `--dry-run`      | Performs the steps up to the checks before delegation and the limit, outputs the result, and writes nothing |

- The plan is read from the Git refs of the coordinator's register. When it is not the decision of a plan, is not `decided`, was closed by an actor that is not a person in the roster, has a digest mismatch, or has expired, the command delegates nothing, outputs the reason, and stops with exit code 1.
- For each item, `granted`, `skipped`, or `refused` and the reason are output in a table, followed by the counts and the limit. An item whose autopilot is already `approved` is `skipped`. An item that, in the values of collect, is not `open`, is neither a todo nor an issue, is blocked by a dependency, or has a `repository` different from that in the plan, and an item refused by `register update` of the receiving side, are `refused`. The checks on the receiving side are authoritative; those on the coordinator's side are performed in advance to avoid useless delegation.
- The daily limit is the coordinator setting `coordinator.limits.daily_autopilot` (default 10). The events in which `coordinator-orchestrator` set autopilot to `approved` on the date of the plan (the date in `run.register_date_timezone`) are counted from the refs of all managed projects, and once the limit is reached, the remaining items are `refused`. When there is a project that cannot be read, they cannot all be counted, so the items are `refused` without delegation. No limit is set on the number of concurrent items.
- The exit code is 0 when nothing was refused, 2 when there are `refused` items, and 1 when the plan cannot be used or the command is used incorrectly.

### 2.4. coordinator dashboard

`coordinator dashboard` recounts the results of `coordinator collect` for each project, and puts the progress across the managed projects into one table. The way of reading and the judgment are the same as in collect (including the Git refs and the judgment of dependencies and the inbox), and the command in this section writes nothing.

```bash
specdojo coordinator dashboard --project prj-0000
specdojo coordinator dashboard --project prj-0000 --today 2026-12-14 --format json
```

| Option                   | Content                                                                                                           |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| `--project <id>`         | The coordinator project that declares `coordinator.manages` (required)                                            |
| `--today <YYYY-MM-DD>`   | The reference date for judging overdue items. The default is the UTC date at execution                            |
| `--format <table\|json>` | The output format. `table` is a Markdown table (default), and `json` is structured values counted in the same way |

- There is one row per value in `manages` (`label`). Even when a project with the same ID is in another repository, it is a separate row with a different `repository`.
- The columns are the numbers of `open`, `in-progress`, `waiting`, and `review` items; the items whose due date (`due_on`) is before the reference date (overdue); the items stopped by dependencies; the items whose autopilot is `approved`; and the number of untriaged items listed in the inbox. The columns for items show both the count and the refs. The headings and columns of the table are written in the language selected with `output_locale` in the settings. `json` is the same with any setting.
- For a project that cannot be read, the reason is output in the row, and a warning is also output to standard error. The exit codes are the same as in `collect`: 0 when everything could be read, 2 when there was a project that could not be read, and 1 for an error.

## 3. git

### 3.1. git

`specdojo git [--project <id>] -- <Git arguments>` serializes operations such as commit, merge, add, rm, restore, and checkout with the `exec-lifecycle` lock of the project, the same lock as the runner and register use. On contention, it waits until it acquires the lock, and releases it after the Git hooks have ended. Standard input and output and the exit code are inherited from Git. After `commit ... -- <pathspec>` succeeds, among the targets that the pre-commit hook formatted and staged, the paths whose working tree matches HEAD are also returned to HEAD in the index (because a commit with a pathspec is performed in a temporary index, and what the hook stages is not reflected in the original index).

```bash
specdojo git --project prj-0001 -- add docs/
specdojo git --project prj-0001 -- commit -m "docs: update guide"
specdojo git --project prj-0001 -- merge feature/prj-0001/update-guide
specdojo git -- status --short
```

`push`, `send-pack`, `http-push`, and `receive-pack` are refused with an error before Git is started. The same applies when global options such as `-C`, `-c`, and `--config-env` are placed before them. For a push, use `specdojo guarded-push` described below. The branches dedicated to synchronization, such as that of the register, continue to be left to their own commands.

Only the built-in commands that are explicitly permitted can be run. The above operations such as commit and merge, and fetch, pull, branch, tag, stash, worktree, and so on, continue to be available. An alias is refused regardless of its content, and unknown subcommands, external `git-*` commands, and replacing what is executed with `--exec-path` are also refused. To prevent a push through a chain of aliases or a shell alias, a form such as `-c alias.publish=push publish` does not pass either. `bisect`, `submodule`, and `for-each-repo`, which can run arbitrary commands, are not permitted either. Specify a permitted built-in command directly for the processing you need.

Reads such as `status`, `log`, `diff`, and `show` need neither the lock nor the project settings. `GIT_OPTIONAL_LOCKS=0` is passed to avoid optional updates of the index. File output with `--output` and calls with `-c` / `--config-env` are treated as writes. There are no additional dependencies, and the existing lock with a heartbeat is used. When the owning process has crashed, a subsequent process can take over the lock 30 seconds after the heartbeat stops.

Writes need `.specdojo/specdojo.config.json`. The project is selected in the order of `--project` → `SPECDOJO_PROJECT` → the name of the current branch → `current_project` → the first entry in `projects`. When the location pointed to by `-C`, `--git-dir`, or `--work-tree` of Git has the settings, the target of the lock is resolved with those settings and the branch of that location (for pointing to a worktree of the same repository). When that location has no settings (such as a product repository without settings), the settings and lock of the working tree where the command was typed are used, and only the Git operation is performed at that location. In a setup with separate product repositories, run it from the project repository as in `specdojo git --project <id> -- -C <product repository> add ...`. Bare repositories and unknown global options of Git are refused before execution. `.env` is not loaded, and the repository-specific environment variables of Git are removed following the existing isolation rules.

This refusal is a restriction on the entry point of the command. It does not isolate configured programs, such as hooks, pagers, external diffs, and communication helpers, that are started from a permitted commit and so on. Manage their settings and execution permissions separately.

In the environment of the executor and reporter of exec and trial (an environment that has `SPECDOJO_AGENT_ROLE`), only reads such as `status`, `log`, `diff`, `show`, `grep`, and `blame` pass. Commands that can write, such as commit, add, reset, config, and branch; `-c`, `--config-env`, `--git-dir`, `--work-tree`, `--namespace`, and `--bare`, which point to other settings or another Git directory; `--output`, which writes to a file; and `grep -O`, which starts an arbitrary command, are refused before Git is started. `--output` and `grep -O` are refused also in an abbreviated form, in a combined form such as `-nO`, and after `--`. Write a path that starts with `-` with a leading `./`. The runner makes the commit after the agent exits. See “Commands that pass in the environment of the executor and reporter” for how the other commands are handled.

In this environment, the following ways of reading a file outside the working tree are also refused. The options are refused even when they point to a file inside the working tree, in an abbreviated or combined form, and after `--`, because a symbolic link inside the working tree can point outside it.

| Command                                                                     | What is refused                                          | What to use instead                                          |
| --------------------------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------ |
| `diff`                                                                      | `--no-index`, and a path outside the working tree        | Specify paths inside the working tree, or commits            |
| Commands that handle diffs, such as `diff`, `log`, `show`, and `range-diff` | `-O<file>`                                               | Specify the paths after `--` and read them in turn           |
| `blame` and `annotate`                                                      | `--contents`, `--ignore-revs-file`, and `-S <file>`      | Use `--ignore-rev <rev>` instead of `--ignore-revs-file`     |
| `grep`                                                                      | `-f <file>` and `--no-index`                             | Use `-e` for patterns, and `--untracked` for untracked files |
| `ls-files`                                                                  | `-X <file>`, `--exclude-from`, `--exclude-per-directory` | Use `-x <pattern>` or `--exclude-standard`                   |
| `rev-parse`                                                                 | `--resolve-git-dir`                                      | Use `--git-dir`                                              |
| `help` and `--help`                                                         | A name that contains `/`                                 | Specify the name of a command or guide                       |

In this environment, `-C <path>` passes only for reading a working tree in the following range.

- The readable locations are all working trees of the project repository and of `repos` of the target project (including those added, or whose `path` is replaced, in `specdojo.local.config.json`). They include the main checkout and other worktrees, not only the worktrees for the task.
- The target project is determined from the settings at the location of `SPECDOJO_EXECUTION_PATH`, which the runner passes. The project repository can also be read from the working tree of a product. A `--project` that differs from the running project is refused.
- A working tree declared in `external_projects` is refused even if it is a worktree of the project repository. An undeclared repository, a location that is not a Git working tree, and more than one `-C` are also refused.
- The location is judged by the real path, after following symbolic links and `..`, and by the repository it belongs to. Git is not started for this judgment, so no command runs from the settings of a repository outside the range.
- No lock is taken, including for `blame` and similar commands.

```bash
specdojo git -- -C ../cli log --oneline -5
```

Uncommitted content in other working trees is the unfinished state of another person or task. Use commits as the basis.

`specdojo git --all-projects --warn-unlocked` checks the running runs of all `projects` in the settings. `external_projects` and narrowing by `SPECDOJO_PROJECT` are not applied, and it cannot be used together with `--project`. `--all-projects` is only for the warning check.

`specdojo git --project <id> --warn-unlocked` is a warning check for pre-commit. It warns when a primary / join run of the selected project is running and the token passed to Git does not match the valid lifecycle lock. It does not stop the commit. The runner and `specdojo git` pass the token they hold to the Git child process, so they are not targets of the warning. A new lefthook scaffold includes this check. In an existing repository, it must be added to pre-commit. It is not serialized with raw Git commands or with the locks of other projects.

#### 3.1.1. git integrate (integrating a work branch)

```bash
# Integrate feature/update-api of the product repository core into its integration branch, and rebuild
specdojo git integrate feature/update-api --project prj-0001 --repo core --body-file tmp/merge-body.txt --build
# Integrate into the integration branch of the project repository
specdojo git integrate feature/prj-0001/update-guide --project prj-0001
```

This command integrates a local work branch into the local integration branch with `--no-ff`. The subject is always `Merge branch '<branch>' into <target>`. The target is `projects.<id>.integration_branch` (`project/<id>/develop` when omitted) for the project repository, and `repos[].integration_branch` (the current branch of that repository when omitted, chosen in the same way as the integration target of `exec run`) for the repository of `--repo`. It does not push, and does not merge into `main`, `master`, `exec/*`, or `project/<id>/sync/*`, whether the settings name them or they are checked out. Without `repos[].integration_branch`, it stops on a detached HEAD.

| Option               | Description                                                                                                                                  |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `--project <id>`     | The project whose settings and lock are used. When omitted, it is selected in the same way as for `specdojo git`                             |
| `--repo <name>`      | A product repository declared in `projects.<id>.repos`. When omitted, the project repository                                                 |
| `--body <text>`      | The body placed below the subject. It cannot be used together with `--body-file`                                                             |
| `--body-file <path>` | The file from which the body is read                                                                                                         |
| `--build`            | Runs `npm run build` after the integration. It can be specified only for a repository of `--repo` whose `repos[].setup.build` is not `false` |

It acquires the `exec-lifecycle` lock (waiting while the runner integrates), and checks the following before the integration. When a condition is not met, it stops without changing anything.

- The target working tree is on the integration branch, and has no uncommitted changes, untracked files, or unfinished operation such as a merge.
- No run that may use the main working tree (a run other than a register run in a worktree) is active.
- The branch to integrate exists locally. `exec/*` and `project/<id>/sync/*` are not accepted, because the runner and `register branch-merge` integrate them respectively.

When it stops because of a conflict or a hook failure, it shows the cause (the files in conflict, or the line of the hook failure) and returns to the state before the start. When `git merge --abort` alone cannot do so, for example because a hook rewrote files, it saves the differences to `specdojo-integrate-<time>.patch` in the Git directory first. Untracked files created by a hook are not deleted, and their names are shown.

The integration is a merge in the working tree of the target, so other runs working in worktrees do not stop. Moving the integration branch from outside with `git fetch . <source>:<target>` or `git branch -f` stops active runs with `agent-git-state-write`.

| Exit code | Meaning                                                                                         |
| --------- | ----------------------------------------------------------------------------------------------- |
| 0         | Integrated. This includes the case where the branch was already integrated and nothing was done |
| 1         | Not integrated. Fix the displayed cause and run it again                                        |
| 2         | Integrated, but the build of `--build` failed. Fix it, and then run `npm run build`             |

It is refused in the environment of the executor and reporter.

### 3.2. guarded-push (push within a guarded range)

```bash
specdojo push-range --project prj-0001
# Note the SHA of Tip: in approved_tip, and run this after the displayed range is approved
specdojo guarded-push --project prj-0001 --expect "$approved_tip"
# Send develop of the declared product repository core (first show the range with push-range and the same arguments)
specdojo guarded-push --project prj-0001 --repo core --branch develop --expect "$approved_tip"
# Send the tip of develop, the integration branch of core, to the declared branch for publication, site/next
specdojo guarded-push --project prj-0001 --repo core --branch site/next --expect "$approved_tip"
```

`--project <id>` is required. The default of `--branch` is the current branch, and the default of `--remote` is `origin`. The local branch and the destination branch have the same name, and only the integration branch of the project (`projects.<id>.integration_branch`, or `project/<id>/develop` when omitted) or `feature/<id>/*` passes. The name of the integration branch is limited to `develop` or `project/<id>/develop`; if the settings have another name, nothing is sent. main, `release/*`, `exec/*`, other projects, branches dedicated to synchronization, tags, and arbitrary refspecs are refused.

`--repo <name>` sends a branch of a product repository declared in `projects.<id>.repos`. `repos[].integration_branch` of that repository (`develop` when omitted), `feature/<id>/*`, `feature/<topic>`, `release/*`, and `hotfix/*` pass, and the default of `--branch` is the current branch of that repository. A name that is not declared is refused. The lock used is that of the project in `--project`. See “Push range of the interactive orchestrator” in the [[specdojo:git-branching-standard|Git Branching Standard]] for the norm on the range of branches. Arbitrary Git arguments, including `--force`, `--force-with-lease`, `--all`, `--mirror`, and `--delete`, are not accepted. With a detached HEAD, `--branch` is required.

When you specify `repos[].preview_branch` of that repository (e.g. `site/next`) in `--branch` with `--repo <name>`, it becomes a send to the branch for publication. The source is the tip of the local integration branch, and the destination is the branch for publication on the same remote. Only a fast-forward, in which the branch for publication on the remote is an ancestor of the tip of the integration branch (or a new creation if it does not exist yet), is sent; a rewind or a divergence is not sent. You can state the source explicitly with `--from <branch>`, but specifying anything other than the integration branch stops the command. `--from` can be used only for a send to the branch for publication, and is refused for other sends and without `--repo`. For a repository that does not declare `preview_branch`, for a name different from the declaration, and for the project repository (without `--repo`), a branch for publication is outside the range. A line for the source (`Source: <integration branch> <commit>`) is added to the display, and `--expect` is compared with the tip of the source.

Before sending, the branch, the remote name, the range of commits, and their number are displayed (with `--repo`, the repository name is also displayed). The destination is the push URL of the specified remote, and multiple push URLs are refused. The actual tip of the destination is obtained to check that it is a fast-forward, without depending on the tracking branch or the upstream setting. When the destination is new, all the commits reachable from the branch are displayed as the number. For an existing branch, it is the difference from the tip. The display is not the number of objects transferred in the actual pack.

`--dry-run` performs only the same checks and display, and does not start the push (the result is the same as that of `push-range`). The checks involve reading from the remote and fetching the objects of the tip, but the local branches, the tracking refs, and `FETCH_HEAD` are not updated. In a normal execution, the checked commit ID is sent to the single ref with the same name (for a send to the branch for publication, to that single ref). It does not depend on the mirror and push refspec settings of the remote, and disables sending tags along and pushing submodules. When the remote receives a conflicting update after the checks, the normal fast-forward check of Git also stops the push.

`--expect <sha>` is optional; it fixes the local tip that may be sent. Pass the complete lowercase SHA shown in `Tip: <sha>` of `push-range` or `--dry-run` (40 digits; 64 digits in a SHA-256 repository) as it is. A shortened SHA, a branch name, and `HEAD` are not accepted. After the lock is acquired, it is compared with the tip of the branch to be sent. If they do not match, the command stops with exit code 1 without starting the push, and displays the specified value, the current tip, and the number of commits in the symmetric difference of the two (the commits reachable from only one of them). If the specified commit does not exist locally, or it is an object other than a commit, the number is displayed as impossible to calculate. The comparison is also performed when it is used together with `--dry-run`. When omitted, the tip at execution is sent as before.

In the execution after approval, add `--expect` to the same project, repo, branch, and remote as when you displayed the range. If it stops because of a mismatch, display the range again and obtain approval again. The compared SHA is passed to the push, so even if the local branch moves after the comparison, subsequent commits are not sent.

From the checks until Git and the hooks end, the `exec-lifecycle` lock of the project, the same lock as `specdojo git` and the runner use, is held. `SPECDOJO_AGENT_ROLE` is passed at startup to the executor and reporter of exec and trial, and a call in which this variable exists is refused before Git is started. This is not a mechanism that isolates operations that remove the environment variable or a modified CLI, so this entry point must also be refused in the permission settings of the executor. Configured programs such as hooks and communication helpers are inside the trust boundary.

The CLI does not give approval on behalf of a person. For an orchestrator, as described in the [[specdojo:orchestrator-operation-guide|Orchestrator Operation Guide]], make only the entry point subject to approval every time, and keep the deny of `git push`. Until the updates to the existing settings and instructions are approved and applied, keep the previous prohibition of push.

### 3.3. push-range (display of the range to send)

```bash
specdojo push-range --project prj-0001
specdojo push-range --project prj-0001 --repo core --branch site/next
```

This command only displays the range that `guarded-push` would send. It uses the same processing as `guarded-push --dry-run`, so the display, the errors when the range cannot be sent, the exit codes, and how it waits for the lock are the same. It accepts `--project`, `--repo`, `--branch`, `--from`, `--remote`, and `--expect` with the same meanings. It has no option that proceeds to a push, and refuses other arguments such as `--force`.

Its name is separate from `guarded-push` so that permission settings that always ask for `guarded-push` can stay as they are while only the display of the range is allowed. Claude Code matches rules in the order of deny, ask, and allow, and an ask rule for `guarded-push` also matches `--dry-run`. To allow the display, add only `push-range` to allow, and change neither the ask for `guarded-push` nor the deny of `git push`.

It reads from the remote and fetches objects, using the Git authentication of the user. It is refused in the environment of the executor and reporter, as `guarded-push` is.

### 3.4. Waiting for GitHub checks (wait-checks)

```bash
# Send the approved SHA, then wait for checks to finish
specdojo guarded-push --project prj-0001 --repo core --expect "$approved_tip" --wait-checks
# Resume waiting for the same SHA without sending again
specdojo wait-checks --project prj-0001 --repo core --commit "$approved_tip"
```

`guarded-push --wait-checks` prints `Push succeeded: <sha>` only after a successful push, releases the push lock, then waits for GitHub checks. When the push fails, it does not start monitoring and returns Git's exit code. A monitoring failure neither reverses nor repeats a successful push. Combining it with `--dry-run`, and specifying `--checks-*` without `--wait-checks`, are refused before the push.

`wait-checks` only monitors: it does not push, fetch, or acquire the push lock. `--project` and `--commit` are required. Use the same `--repo` and `--remote` (default `origin`) as for the push. `--commit` accepts a full lowercase SHA (40 or 64 digits), not `HEAD` or a branch name.

Both commands select the host and repository from the specified remote's single push URL (GitHub HTTPS or SSH), independently of its fetch URL or gh's default repository. Install `gh` and log in to that host first. Calls from executors and reporters are refused.

GitHub CLI `gh` 2.46.0 or later and authentication to the target host are required. Configure authentication in the calling environment. SpecDojo does not read `.env` files. Requests use `gh api --hostname <host> --method GET` with `per_page=100` and explicit `page` values; failed logs use `gh run view --repo --attempt --job --log-failed`. Unsupported arguments are reported as `gh_unsupported_argument` with an upgrade instruction.

The commands paginate through all Actions runs, check runs, and the latest commit status per context for the SHA, including checks attached to the same SHA on other branches. Success on another branch never excludes a failure, so that failures for the specified SHA are not missed. They report failures as soon as they appear and continue waiting for the rest. When a failed Actions run completes, they display job and step names and the tail of the failed log (at most 40 lines and 8000 characters). If logs cannot be obtained, they direct you to GitHub and still treat the check as failed. Before display, known credential formats, credential assignments, and values declared by Actions `add-mask` are redacted. Subprocess stderr is never displayed.

After every check finishes and the same list is obtained twice consecutively, the commands print a summary and return an exit code. `success`, `neutral`, and `skipped` count as success; other conclusions, including `cancelled` and `timed_out`, count as failures. An exception applies when the latest run with the same workflow ID and branch has a larger run number than a cancelled run and concludes with `success`: the older `cancelled` run and cancelled check runs belonging to its check suite are excluded from failures. This also covers runs triggered by different push and pull request events. Cancellations without a verified replacement and `failure` results (including runner acquisition failures) remain failures. Checks registered at a future time cannot be predicted; run the monitoring command again for delayed external checks.

| Option                              | Meaning                                       |
| ----------------------------------- | --------------------------------------------- |
| `--checks-timeout <duration>`       | Overall wait limit; default `30m`             |
| `--checks-start-timeout <duration>` | Limit for initial registration; default `60s` |
| `--checks-interval <duration>`      | Polling interval; default `5s`                |

Write durations as `<positive integer><s|m|h|d>`. Without a unit, the number is in seconds. The maximum is one day (86400 seconds). Each gh request is also limited to the shorter of 30 seconds and the remaining overall time. Request failures and individual request timeouts are retried at the configured polling interval. Three consecutive failed polling rounds stop monitoring with exit code 8; a fully fetched snapshot resets the counter. If the overall timeout is reached first, the exit code is 2. After a retry, two consecutive matching complete snapshots are required again. Authentication failures, a missing `gh`, invalid arguments, and malformed responses stop monitoring without retries. Interrupting the wait with Ctrl+C does not change the commit already pushed.

| Exit code      | Check result and next action                                                                                                                                                                  |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0              | At least one check exists and all have finished successfully                                                                                                                                  |
| 1, 128 or more | A failure before monitoring starts: invalid arguments or settings, a refused push range (1), or a failed push (Git's exit code). Nothing was pushed unless `Push succeeded:` is displayed     |
| 2              | Overall timeout. Resume with `wait-checks` and the displayed SHA                                                                                                                              |
| 3              | No checks appeared before the registration deadline and no workflows are active. Configure CI or confirm that checks are unnecessary                                                          |
| 4              | `gh_missing`. Install GitHub CLI and resume monitoring                                                                                                                                        |
| 5              | `not_authenticated`. Run `gh auth login` for the reported host and resume monitoring                                                                                                          |
| 6              | `not_started`. Active workflows exist but checks have not appeared. Check triggers, branch/path filters, and Actions permissions                                                              |
| 7              | Failed checks. Fix the reported failure                                                                                                                                                       |
| 8              | The check results could not be obtained: a network or access error, a malformed response, or an unsupported push URL. Check connectivity, repository access, the gh version, and the push URL |

When the last list obtained contains a failure, the commands end with 7 even if a timeout or a request error occurs while they wait for the remaining checks.

### 3.5. Commands that pass in the environment of the executor and reporter

The runner passes `SPECDOJO_AGENT_ROLE` when it starts the executor and reporter of exec and trial. In an environment that has this variable, the CLI lets only the commands in the following list pass, and refuses the other commands with exit code 1 before starting any processing. The refusal message states that the call comes from the environment of an agent, and that the runner performs commits, state transitions, and pushes after the agent exits. The operations of a person and an orchestrator, which do not have the variable, do not change.

- `exec`: `validate` (except `--commit`), `status`, `slots`, `refresh`, `queue status`, `records audit`, `worktree status`, `trial status`
- `register`: `build`, `history`, `log`, `show`, `branch-guard`, `branch-check`
- `catalog`: `validate`, `build`, `plan validate`, `plan prompt`, `plan scaffold`, `scaffold`
- `schedule`: `strategy generate`, `build`
- `index`: `build`, `kata-column`, `lookup`, `replace`, `history`, `stale-translations`, `broken-refs`
- `trace`: `specs`, `stale`, `touched`
- `test-docs`: `generate` (except `--commit`), `collect`, `stamp`
- `grade`: `list`, `validate`, `result`, `prune` (except `--yes`)
- `kata`: `list`, `show`, `status`
- `routine`: `validate`, `list`, `status`
- `job`: `validate`, `list`, `checkpoint show`
- `orchestrator`: `brief`, `watch-status`
- `coordinator`: `collect`, `dashboard`
- Others: `build`, `yaml-pages build`, `dashboard build`, `where`, `doctor`, `config show`, `project list`, `notice list`, `agent launch`, `git` (reads only; see “git”)

What passes is reads and checks, the rebuilding of generated files that the common conventions of the plan have the executor run (`catalog build`, `register build`, `exec refresh`, `index build`), `plan prompt`, `plan scaffold`, and `scaffold` of `catalog` and `strategy generate` and `build` of `schedule`, which the plan of a planning todo (`catalog-planning`, `strategy-planning`) has the executor run, and the route by which the runner starts an agent (`agent launch`). Filing and state transitions of the register, execution and bookkeeping of exec, writing out settings, pushes, and so on are refused even with `--dry-run`. A command that is not in the list is refused, so a new command cannot be used from an agent until it is added to the list (`src/shared/agent-role.ts`).

This is a restriction on the entry point that stops mistaken calls, not authentication. It does not isolate operations that remove the environment variable, a modified CLI, or Git that does not go through `specdojo`, so use it together with the permission settings of the agent and the checks of the Git state and the protected settings by the runner.

## 4. Related guides

| Details                                     | See                                                                                |
| ------------------------------------------- | ---------------------------------------------------------------------------------- |
| Orchestrator operation                      | [[specdojo:orchestrator-operation-guide\|Orchestrator Operation Guide]]            |
| Coordinator orchestrator                    | [[specdojo:coordinator-orchestrator-guide\|Coordinator Orchestrator Design Guide]] |
| Register operation                          | [Register Operation Guide](../guides/register-operation-guide.md)                  |
| exec operation (choosing an execution path) | [exec Operation Guide](../guides/exec-operation-guide.md)                          |
