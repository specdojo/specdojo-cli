# SpecDojo

English | [日本語](https://github.com/specdojo/specdojo-cli/blob/main/README.ja.md)

SpecDojo is a dojo for practicing Continuous Specification Engineering (CSpE, nicknamed Spec-Dō, "the way of specification"). For the definition of the field, see the "Field: Continuous Specification Engineering" chapter of [SpecDojo's philosophy](https://docs.specdojo.org/ja/specdojo/philosophy/specdojo-philosophy.html) (Japanese).
It builds a system for creating specifications and designs and keeping them current through operations. You record decisions in a register, write deliverables in practice by following kata, keep training through grading, and judge completion through review. People and generative AI can create, verify, and update the same deliverables, and for spec-driven development tools, SpecDojo covers the specification and design system upstream of them.

SpecDojo is an open-source toolkit that aims to make civic tech sustainable by reducing comprehension debt. Its kata provide patterns for reconstructing specifications and requirements from existing code and records, distinguishing evidence from assumptions, confirming them with people, and recording decisions. It supports both new work and the recovery of knowledge from existing systems.

**Record, give it form, and keep sharpening it.**

**You can start with just the register.** Begin with two lines of configuration and expand only as you need to. You can try the whole flow through conversation: installation and Git flow setup, filing items in the register and running them with AI, and operating with a schedule and routines. For the steps, see the [Quick Start guide](https://docs.specdojo.org/en/specdojo/guides/quick-start-guide.html).

Start with the [Quick Start guide](https://docs.specdojo.org/en/specdojo/guides/quick-start-guide.html) and the [Civic Tech Starter Guide](https://docs.specdojo.org/en/specdojo/guides/civic-tech-starter-guide.html). The [English documentation](https://docs.specdojo.org/en/) includes five starter kata. The English edition is being built in stages; the full [documentation site](https://docs.specdojo.org/ja/) is in Japanese, which remains the source of truth. Pages linked below without an English edition are Japanese.

| Dojo term | SpecDojo mechanism                                                                                                                                        |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Kata (型) | Rulebooks, recipes, samples, and templates that define how to create deliverables                                                                         |
| Waza (技) | The `specdojo` CLI: register to record decisions, practice to create deliverables, grading to check quality, review to check completion                   |
| Ryu (流)  | The `approach` that connects deliverables, kata, and waza. It states, per task, how closely the kata is followed when using waza (shu-ha-ri and the like) |

## What you can do

### Register — keep what you notice, in a defined form

Record not only work but also decisions, pending items, observations, risks, and change requests in the same register. Choosing the item type gives you a body structure, so a record such as "compare the options and write down the reason" keeps its shape.
The source of truth is Markdown, so you can read it directly with `git log`, and still read it three years later without SpecDojo.
Decision logs, issue logs, and risk registers are generated from these records.

### Work through conversation

Once you place the bundled interactive orchestrator, you can make progress just by saying what you want to do.
What you investigate and discuss becomes the body of the item file as it is, so you do not have to summarize it again.
Operations that change state are presented for your approval before they run, and `git push` and destructive operations are never performed.

### Kata and practice — expand into deliverable kata when you need them

SpecDojo has more than 100 writing rules, procedures, templates, and samples, covering requirements, design, testing, and operations.
Declare only what you use in a catalog, and create deliverables in practice by following the kata. You do not need to prepare everything from the start.

### Grading and review — record quality evaluation and completion judgment separately

`grade` evaluates the quality of a deliverable against common viewpoints, and `review` checks that result against the run records and completion criteria to decide whether the task may be completed. Quality findings and unmet task items are not mixed up, and the final confirmation to `ready` is made by a person.

In v0.3.0, `grade` is experimental. The npm package provides the building blocks such as `grade list` / `plan` / `apply` / `validate` / `result`, but the development script `tools/grade/run-per-document.sh` in the SpecDojo repository, which runs them end to end, is not included in the package. To evaluate deliverables, also set the project's `catalog_path`. For the steps to evaluate one document with the building blocks, see the [CLI Command Reference](docs/ja/specdojo/references/command-reference.md#81-npm-package-で-1-文書を評価する) (Japanese).

[specdojo.org](https://specdojo.org/) introduces SpecDojo's philosophy and how to get started. Detailed documents are published on the [SpecDojo documentation site](https://docs.specdojo.org/ja/) (Japanese).

## Role of this README

This README shows people who visit the repository on GitHub or a package page an overview of SpecDojo, how to get it, and entry points to the detailed documents.
The details of the document system and CLI operations are not duplicated here; the documentation site is the source of truth.

## Getting started

Current changes are summarized in the [CHANGELOG](CHANGELOG.md). If you are updating from v0.2.1, the review viewpoints, rubrics, and review templates contain incompatible changes, so read the
[v0.3.0 migration guide](docs/ja/specdojo/guides/release-v0-3-0-migration-guide.md) (Japanese) first.

### Install with npm

Prepare Node.js 22.17 or later, npm, Git, and your chosen agent CLI. For OS-specific installation examples, Git name and email settings, CLI sign-in, and checks, see "Prerequisites" in the [Quick Start guide](https://docs.specdojo.org/en/specdojo/guides/quick-start-guide.html).

By default, to keep SpecDojo's records out of the product's Git history, you start with the following **separate-repository layout**.

- **Product repository** `app1/`: holds the source code and product documents such as specifications and designs.
- **Project repository** `app1-specdojo/`: holds project documents such as the register, plans, and run records, plus the kata that define how to write documents. One project repository can hold multiple projects.
- **Worktree directory** `app1-specdojo-worktrees/`: where Git worktrees are created to isolate changes for each task. The name is derived from the project repository's directory name.

```text
app1-workspace/
├── app1/             # product repository
├── app1-specdojo/    # project repository
└── app1-specdojo-worktrees/ # working area for each task
```

Create the project repository next to the `app1/` you are already developing, and install SpecDojo.

```sh
mkdir app1-workspace
mkdir app1-workspace/app1-specdojo
git -C app1-workspace/app1-specdojo init
cd app1-workspace/app1-specdojo
npm init -y
npm install --save-dev specdojo
npx specdojo init
```

SpecDojo is a document and run-management tool used during development, so install it with `--save-dev`. Kata is the collective name for the rules, procedures, templates, and samples used to write deliverables. Kata are also referenced from the installed package, so `package-lock.json` pins them to the same version as SpecDojo.

If you answer the questions from `specdojo init`, it creates the `prj-0001` configuration, the register, the roster of people and AI, the settings for AI execution, and the npm scripts that launch the orchestrator. In the example of delegating work to AI with Claude Code, choose `claude` as the provider and answer "yes" to the exec question. Existing files are not overwritten, and you can check what will be created beforehand with `--dry-run`.

On Windows you can use Git Bash from Git for Windows as well as WSL. Run `git config --global core.longpaths true` before cloning, and set up with `npx specdojo init --no-tmux`. For line endings and checking the agent sandbox, see "Windows と Git Bash で使う" in the [Quick Start guide](docs/ja/specdojo/guides/quick-start-guide.md).

It also adds lines to `.gitignore` that exclude `node_modules/` and SpecDojo's generated files (`docs/**/generated/*`, `.specdojo/doc-index.json`, and so on) from Git, and a `.gitattributes` that checks out text files with LF line endings. If you already track `node_modules/` or generated files in Git, follow the guidance shown, untrack them, and commit.

To upgrade, use `npx specdojo update`. It shows the `CHANGELOG.md` entries between the current and target versions before updating, and when files distributed by `config scaffold` differ from the new version, it shows the differences and asks whether to apply them. You can check beforehand with `--dry-run`. For the first upgrade from a version without `update` (up to 0.9.2), call `npx specdojo@latest update` (or `npx specdojo@<version> update` to pick a version).

`@specdojo/docs-lint` is not required. Add it only if you want checks for SpecDojo documents, following the [Docs Editing Guide](https://docs.specdojo.org/ja/specdojo/guides/docs-editing-guide.html) (Japanese).

### Launch the orchestrator

SpecDojo bundles an interactive orchestrator that turns conversation into CLI operations. If you chose Claude Code in `init`, launch it with the added npm script.

```sh
npm run orch:opus
```

`orch:sonnet` is also added. These scripts launch Claude Code through `specdojo orchestrator launch --provider claude`. For detailed settings for each provider, see the [Orchestrator Operation Guide](https://docs.specdojo.org/ja/specdojo/guides/orchestrator-operation-guide.html) (Japanese).

| provider      | Placed at                                   | Launch (when `package.json` exists) |
| ------------- | ------------------------------------------- | ----------------------------------- |
| `claude`      | `.claude/agents/specdojo-orchestrator.md`   | `npm run orch:opus` and others      |
| `opencode`    | `.opencode/agents/specdojo-orchestrator.md` | `npm run orch:opencode`             |
| `antigravity` | `.specdojo/antigravity/orchestrator.md`     | `npm run orch:agy` and others       |
| `codex`       | `.specdojo/codex/orchestrator.md`           | `npm run orch:sol` and others       |

To manage each setting separately, use `config init` and `config scaffold` described in "Configure settings individually" below.

Antigravity CLI (`agy`) provider support, removed in 0.10.0, is restored. The [Antigravity FAQ](https://antigravity.google/docs/faq) (checked 2026-12-04) permits running the unmodified official `agy -p` under your own login, including as a tool or subagent called by another harness. Direct use of credentials or entitlements inside third-party software, modifying or bypassing the runtime, turning it into a raw model proxy for an external agent loop, and sharing, pooling, or reselling entitlements are prohibited. Use `init --provider antigravity --exec` or `config scaffold --provider antigravity` for repository settings; user-level generation (`--global`) remains unsupported. See the [Orchestrator Operation Guide](https://docs.specdojo.org/ja/specdojo/guides/orchestrator-operation-guide.html) (Japanese) for launch and migration steps.

#### Using a Dev Container (optional)

If you use a Dev Container as your environment, running the following command in addition to placing the orchestrator generates a `.devcontainer/` with the CLI of the specified provider built in.

```sh
npx specdojo devcontainer scaffold --provider claude --dry-run
npx specdojo devcontainer scaffold --provider claude
```

An existing `.devcontainer/` is not overwritten; specify `--force` only when you want to replace it. The generated configuration stores the provider's configuration directory in a named volume and does not mount host credentials, private keys, or `.env`. After generation, start the container from VS Code or similar, and you can launch the orchestrator right away in an isolated environment. Ollama connection, cron, and tmux can be added with `--ollama`, `--cron`, and `--tmux` respectively.

### Operate through conversation

Once launched, just say what you want to do. The orchestrator translates it into commands and shows you the content before running it.

```text
You: I want to start this project. First set up the register and file the first task.
Orchestrator: I'll set up the register and file one todo.
           - Content: type todo, title "First task", priority high
           - Impact: creates the register files and commits them to develop
           Is that OK?
You: Please go ahead.
```

Commands are not shown by default, only when you ask. Operations that change state run after your approval, and `git push` and destructive operations are never performed. Running a filed item,
checking the status, and generating deliverables proceed in the same way.

```text
Run PJR-XXXX
What's the current status?
I want to check the kata rulebook
```

For more on how to proceed, see the [Orchestrator Operation Guide](https://docs.specdojo.org/ja/specdojo/guides/orchestrator-operation-guide.html) (Japanese).

### Use the CLI directly

You can also operate without the orchestrator. File a `todo` that represents the work to be done in the register that `init` created, and generate the list.

```sh
npx specdojo register add \
  --project prj-0001 \
  --type todo \
  --title "First task"
npx specdojo register build --project prj-0001
```

### Connect a product repository and run

Before having AI change the product, add the product repository in the same workspace to `projects.prj-0001` in `.specdojo/specdojo.config.json`.

```json
"repos": [
  {
    "name": "app1",
    "path": "../app1",
    "integration_branch": "main"
  }
]
```

Write the completion criteria in the item file, and run with the Claude Code executor and reporter specified.

```sh
npx specdojo exec run \
  --project prj-0001 \
  --register PJR-XXXX \
  --worktree \
  --executor-by claude-executor \
  --reporter-by claude-reporter
```

After it finishes, check the commits in both repositories and the product's behavior.

```sh
git -C ../app1 log --oneline -1
git log --oneline -1
npm --prefix ../app1 run dev
```

A person reviews the result and deliverables, leaves any improvements they notice as the next `todo` or `issue`, and then closes the original register item.

```sh
npx specdojo register add \
  --project prj-0001 \
  --type todo \
  --title "Next improvement" \
  --commit
npx specdojo register close \
  --project prj-0001 \
  --id PJR-XXXX \
  --conclusion "Completion criteria met" \
  --commit
```

To record in the register alongside `exec run` and finish only that change through to commit, add `--commit` to `register add` / `update` / `renumber` or a state transition command. It waits until a `register lifecycle` slot of the same project is free, then records, regenerates the list, and commits without including other uncommitted changes. If the target item file or event already has a difference, it stops before recording to avoid mixing changes.

The steps so far run without copying kata into your repository. The generated `todo` item file is what you edit, and
`generated/pjr-index.md` is the list built from the item files. Using the ID that `register add` printed, you can check the contents of the execution plan (exec plan)
before asking AI to do the work.

```sh
npx specdojo exec plan --project prj-0001 --register PJR-XXXX
```

Kata are referenced from the npm package by default. Check the rulebooks (the writing rules for each deliverable) in effect, and use `eject` to copy them into your repository only when you want to change them in your project.

```sh
npx specdojo kata list --kind rulebook
npx specdojo kata show specdojo:pjr-rulebook
npx specdojo kata eject --id specdojo:pjr-rulebook
```

After finishing the provider settings, you can have AI run the same register item. After a successful run, a person reviews the run result and deliverables and closes the register item.

```sh
npx specdojo exec run --project prj-0001 --register PJR-XXXX
```

AI runs take from a few minutes to tens of minutes, and a `routine` registered as a recurring task runs at the set time. If you want runs to continue regardless of the state of your work machine, a sample configuration that connects remotely to an always-on host is shown in the
[Always-on Host Operation Guide](https://docs.specdojo.org/ja/specdojo/guides/remote-host-development-guide.html) (Japanese).

### Configure settings individually

If you prefer to manage each setting separately instead of using the interactive `init`, run `config init` and the provider's `config scaffold` in turn.

```sh
npx specdojo config init
npx specdojo config scaffold --provider claude
```

The configuration that `config init` creates is a minimal one that starts from the `prj-0001` register. To use a different project ID or layout, edit `.specdojo/specdojo.config.json`.

- `current_project`: the project used when `--project` is omitted.
- `projects`: defines the projects handled in this project repository. Multiple projects can be registered.
- `base_path`: the base path where each project's documents are placed.

For the settings to add when moving on to the deliverables catalog or schedule, see the [SpecDojo Configuration Reference](https://docs.specdojo.org/ja/specdojo/references/specdojo-config-reference.html) (Japanese).

### Install as a template repository

If you want to place SpecDojo's source and the whole document system from the start and customize them, instead of referencing the npm package, create a new repository with **Use this template** on this repository.
For normal use, the npm installation is recommended because it keeps update differences small.

For the initial setup after installation and the steps to complete the first task, see the [Quick Start guide](https://docs.specdojo.org/en/specdojo/guides/quick-start-guide.html).
To start from the big picture, see the [SpecDojo Overview Guide](https://docs.specdojo.org/ja/specdojo/guides/specdojo-overview-guide.html) (Japanese).

## License

This repository is licensed under the MIT License. See [LICENSE](LICENSE) for details.

## Feedback

Issues and Pull Requests are welcome.
